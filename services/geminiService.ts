

import { GoogleGenAI, Type } from "@google/genai";
import type { InvoiceData, TrainingExample } from "../types.ts";

function constructPrompt(pdfText: string, examples: TrainingExample[]): string {
    const examplesString = examples.map(ex => {
        const cleaningInstruction = ex.companyNameCleanRule 
            ? `\nInstruction: To get the correct company name, remove "${ex.companyNameCleanRule}".`
            : '';

        let amountInstruction = '';
        if (ex.amountCalculationRule === 'BELOB_2PERRABAT_PLUS_FRAGT' && ex.baseAmountForCalculation !== undefined && ex.fragtAmountForCalculation !== undefined && ex.correctData.totalAmount) {
             amountInstruction = `\n**AMOUNT CALCULATION RULE FOR "${ex.correctData.companyName}":** The \`totalAmount\` for invoices from this supplier is NOT directly present in the text. It MUST be calculated.
1.  First, find the base amount ("Beløb"). In this example, the correct base amount was \`${ex.baseAmountForCalculation.toFixed(2)}\`.
2.  Second, find the freight amount ("Fragt"). In this example, the freight amount was \`${ex.fragtAmountForCalculation.toFixed(2)}\`. If no freight amount is found, assume it is 0.
3.  Then, you MUST apply the formula: \`((base_amount * 0.98 * 1.25) + fragt_amount)\` to get the final \`totalAmount\`.
The correct final amount for this example is ${ex.correctData.totalAmount.toFixed(2)}.`
        } else if (ex.amountCalculationRule === 'BELOB_2PERRABAT' && ex.baseAmountForCalculation !== undefined && ex.correctData.totalAmount) {
            amountInstruction = `\n**AMOUNT CALCULATION RULE FOR "${ex.correctData.companyName}":** The \`totalAmount\` for invoices from this supplier is NOT directly present in the text. It MUST be calculated.
1.  First, find the base amount ("Beløb"). In this example, the correct base amount was \`${ex.baseAmountForCalculation.toFixed(2)}\`.
2.  Then, you MUST apply the formula: \`(base_amount * 0.98 * 1.25)\` to get the final \`totalAmount\`.
The correct final amount for this example is ${ex.correctData.totalAmount.toFixed(2)}.`
        }
        
        const initialExtractionInfo = ex.initialExtraction
            ? `
This was the AI's initial incorrect attempt to extract data:
\`\`\`json
${JSON.stringify(ex.initialExtraction, null, 2)}
\`\`\`
The user has corrected this. Your goal is to learn from the correction.
`
            : '';

        return `
---
Example Invoice Text:
\`\`\`
${ex.pdfText.substring(0, 2000)}
\`\`\`${initialExtractionInfo}${cleaningInstruction}${amountInstruction}
Correct JSON Output (This is the ground truth):
\`\`\`json
${JSON.stringify(ex.correctData, null, 2)}
\`\`\`
---
`}).join('\n');

    let specialInstructions = '';
    if (pdfText.toLowerCase().includes('brands of scandinavia')) {
        specialInstructions = `
**SPECIAL RULE DETECTED: BRANDS OF SCANDINAVIA INVOICE**
This is an invoice from "Brands Of Scandinavia". For these specific invoices, you MUST follow these non-negotiable rules:
1.  **Company Name Override:** The \`companyName\` in the final JSON output MUST be \`"FREEQUENT"\`. This is a mandatory override.
2.  **Total Amount Rule:** The \`totalAmount\` MUST be the smaller, discounted value. This value is always located next to the text \`"i alt"\`. You MUST prioritize this value over any other total on the invoice.
These special rules for "Brands of Scandinavia" invoices take precedence over any other instructions.
`;
    }

    const prompt = `
You are an AI assistant that extracts data from Danish invoices (Faktura) and returns it as JSON.
Your task is to analyze a new invoice by learning from user-provided examples. These examples are your absolute source of truth.
${specialInstructions}
**CRITICAL LEARNING INSTRUCTIONS:**

1.  **Exact Logic Replication:** You MUST replicate the logic demonstrated in the examples. Do not simply find similar text; understand the *transformation* from the invoice text to the final JSON. If an example includes an 'initial incorrect attempt', analyze what was wrong and why the user's 'Correct JSON Output' is the right answer.

2.  **Manual Overrides (Very Important):** Sometimes, the user will provide a \`companyName\` in the JSON that is NOT literally present in the invoice text. This is a deliberate correction. You must learn the context. For example, if an invoice is from "Brands Of Scandinavia A/S" and the user's corrected JSON says the \`companyName\` is "FREEQUENT", you must learn this association. When you see a new invoice from "Brands Of Scandinavia A/S", you must also output "FREEQUENT" as the company name.

3.  **Prioritize Hints:** The examples may contain "Instruction" or "RULE" notes. These are NOT optional.
    -   If a \`companyNameCleanRule\` is given (e.g., remove "A/S"), you MUST apply it.
    -   If an \`AMOUNT CALCULATION RULE\` is provided, you MUST follow the formula exactly to derive the totalAmount. This may involve finding multiple values in the text (like a base amount and a freight amount) and performing arithmetic.
    -   The user is teaching you which value is the correct \`totalAmount\` by selecting it. Pay close attention to the context around the correct amount in the example text to learn which one to choose in new invoices.

The required fields are:
- invoiceDate: The invoice date (Fakturadato), in YYYY-MM-DD format.
- companyName: The name of the company that issued the invoice, corrected based on the examples.
- invoiceNumber: The invoice number (Fakturanr.). Can be null if not found.
- totalAmount: The final total amount, including taxes. This must be a number.
- currency: The currency of the total amount. Can be "kr", "SEK", or "EUR". If not specified, default to "kr" for Danish invoices.

${examples.length > 0 ? `Here are the user's ground truth examples. Learn from them:\n${examplesString}` : ''}

Now, analyze the following new invoice text. Apply the exact logic from the examples to this text and return the JSON.

New Invoice Text:
\`\`\`
${pdfText}
\`\`\`
`;
    return prompt;
}

export const findInvoiceComponents = async (pdfText: string): Promise<{ amounts: string[], fragtAmount: string | null }> => {
    const prompt = `
    Your task is to act as a highly specialized data extraction expert for Danish invoices.
    Your goal is to find two types of information:
    1. A list of all distinct numerical values that could be considered a "total amount", a subtotal, or a component of a total.
    2. The specific value for freight cost, labeled "Fragt".

    Follow these rules with extreme precision:

    **Part 1: Finding All Potential Amounts (\`amounts\`)**
    1.  **Primary Target ("Beløb"):** Your most important task is to find the subtotal amount, which is almost always labeled "Beløb" in a summary table. This value is the base for calculations. If you find this specific "Beløb" value, you MUST place it as the *first* item in the output \`amounts\` array.
    2.  **Other Keywords:** After identifying the primary "Beløb", scan the document for other numerical values located near or under keywords like "amount", "total", "subtotal", "moms", "vat", "at betale", "i alt", "fragt", and "Fakturabeløb i". Yes, you should include the "Fragt" amount in this list as well.
    3.  **Formatting:** All amounts in the \`amounts\` array MUST be returned as strings. Use a comma (,) as the decimal separator. CRITICALLY, you must remove any thousands separators (like periods or spaces). For example, a value of \`5.667,66\` must be returned as \`5667,66\`.
    4.  **Uniqueness:** The returned array should only contain unique values.

    **Part 2: Finding the Specific "Fragt" Amount (\`fragtAmount\`)**
    1.  **Specific Location:** The "Fragt" amount is typically found at the bottom of the invoice, often inside a rectangular box or a summary table.
    2.  **Keyword Association:** Locate the exact word "Fragt". The numerical value for the freight cost is usually just below it or in the same row.
    3.  **Formatting:** The \`fragtAmount\` value MUST be a string formatted with a comma (,) as the decimal separator, with thousands separators removed (e.g., "82,00").
    4.  **No Fragt:** If you cannot find a clear "Fragt" value, you MUST return \`null\` for the \`fragtAmount\` field. Do not guess.

    **JSON Output:**
    You MUST return a valid JSON object with two keys:
    - "amounts": An array of strings containing all potential total/subtotal/component values. This should never be null, but can be an empty array.
    - "fragtAmount": A string with the formatted "Fragt" value, or \`null\` if not found.

    Invoice Text to Analyze:
    \`\`\`
    ${pdfText.substring(0, 4000)}
    \`\`\`
    `;
    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        amounts: { 
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                            description: "An array of potential total amounts or component amounts found in the text, formatted correctly."
                        },
                        fragtAmount: {
                            type: Type.STRING,
                            description: "The specific freight amount found in the text, or null if not found."
                        }
                    },
                    required: ["amounts", "fragtAmount"]
                },
            },
        });

        const jsonText = response.text.trim();
        if (!jsonText) {
            throw new Error("API returned an empty response for invoice components.");
        }

        const parsedData = JSON.parse(jsonText);
        return {
            amounts: Array.isArray(parsedData.amounts) ? parsedData.amounts : [],
            fragtAmount: parsedData.fragtAmount || null
        };
    } catch (error) {
        console.error("Error finding invoice components:", error);
        if (error instanceof Error && error.message.includes('Requested entity was not found.')) {
            throw new Error("API_KEY_ERROR: Requested entity was not found. This might indicate an invalid or expired API key, or insufficient permissions. Please re-select your API key.");
        }
        throw new Error("Failed to extract invoice components from AI.");
    }
};


export const extractInvoiceDetails = async (
  pdfText: string,
  examples: TrainingExample[]
): Promise<InvoiceData> => {
  try {
    const prompt = constructPrompt(pdfText, examples);
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    const response = await ai.models.generateContent({
        model: "gemini-3-pro-preview",
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    invoiceDate: { type: Type.STRING, description: "Invoice date in YYYY-MM-DD format." },
                    companyName: { type: Type.STRING, description: "Name of the company issuing the invoice." },
                    invoiceNumber: { type: Type.STRING, description: "The unique invoice number." },
                    totalAmount: { type: Type.NUMBER, description: "The total amount including VAT." },
                    currency: { type: Type.STRING, description: "The currency of the total amount (e.g., 'kr', 'SEK', 'EUR')." },
                },
                required: ["invoiceDate", "companyName", "totalAmount"]
            },
        },
    });

    const jsonText = response.text.trim();
    if (!jsonText) {
      throw new Error("API returned an empty response for invoice details.");
    }

    const parsedData = JSON.parse(jsonText);
    const currency = parsedData.currency;

    return {
        invoiceDate: parsedData.invoiceDate || null,
        companyName: parsedData.companyName || null,
        invoiceNumber: parsedData.invoiceNumber || null,
        totalAmount: typeof parsedData.totalAmount === 'number' ? parsedData.totalAmount : null,
        currency: (currency === 'SEK' || currency === 'EUR' || currency === 'kr') ? currency : 'kr',
    };
  } catch (error) {
    console.error("Error calling Gemini API:", error);
    if (error instanceof Error && error.message.includes('Requested entity was not found.')) {
        throw new Error("API_KEY_ERROR: Requested entity was not found. This might indicate an invalid or expired API key, or insufficient permissions. Please re-select your API key.");
    }
    if (error instanceof Error && error.message.includes('json')) {
        throw new Error("Failed to get a valid JSON response from the AI. The invoice format might be too complex. Please try adding a training example.");
    }
    throw new Error("Failed to extract invoice details from AI.");
  }
};