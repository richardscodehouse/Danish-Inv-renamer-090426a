
# Danish Invoice Renamer AI

This is an intelligent tool to automatically rename Danish PDF invoices by extracting key information like date, company name, invoice number, and total amount. It features a learning module to improve accuracy on various invoice formats.

## How to Run Locally on Windows

This application is designed to run directly from your computer without any complex setup.

### Prerequisites

You only need one thing installed on your computer:
*   **Python 3**: The application uses a simple web server that comes with Python.
    *   You can download it from [python.org](https://www.python.org/downloads/).
    *   **Important**: During installation, make sure to check the box that says **"Add Python to PATH"**.

### Running the Application (One-Click)

1.  Make sure you have all the application files (`index.html`, `index.tsx`, etc.) and the `start.bat` file in the same folder.
2.  Simply **double-click the `start.bat` file**.

That's it! This will automatically:
*   Start a local web server.
*   Open the application in your default web browser, ready to use.

### First-Time Setup: API Key for Advanced Models

The first time you launch the app, or if your API key becomes invalid, the application will prompt you to select a **Google AI Gemini API Key**.
*   This application uses advanced Gemini models that require a paid API key from a Google Cloud Project with billing enabled.
*   When prompted, click the "Select API Key" button. A dialog will appear where you can select or create an API key associated with a billed project.
*   The key will be managed by the environment, so you won't have to enter it again on this computer unless it expires or becomes invalid.
*   For more information on billing, please visit [ai.google.dev/gemini-api/docs/billing](https://ai.google.dev/gemini-api/docs/billing).

### Stopping the Application

To stop the app, simply close the black command prompt window that opened when you double-clicked `start.bat`.

---

## Troubleshooting

If you encounter issues, please check the following common problems and solutions.

### "This app can't run on your PC" Error when running `start.bat`

This is usually a security feature of Windows called SmartScreen, especially if you downloaded the files as a ZIP archive.

**Solution:**
1.  Right-click on the `start.bat` file.
2.  Select **Properties**.
3.  At the bottom of the **General** tab, you might see a security message: "This file came from another computer and might be blocked to help protect this computer."
4.  Check the **Unblock** checkbox next to this message.
5.  Click **Apply**, then **OK**.
6.  Try double-clicking `start.bat` again.

If that doesn't work, your antivirus software might be blocking the script. Check your antivirus software's quarantine or logs to see if it has flagged `start.bat`.

### Script says "Python 3 could not be found"

This means Python is either not installed or not configured correctly in your system's PATH.

**Solution:**
1.  Download the latest version of Python 3 from [python.org](https://www.python.org/downloads/).
2.  Run the installer.
3.  **VERY IMPORTANT**: On the first screen of the installer, make sure you check the box at the bottom that says **"Add python.exe to PATH"**.
4.  Finish the installation and try running `start.bat` again.

### The browser opens to a blank page or a "Page Not Found" error

This means the server started, but the files aren't being served correctly.

**Solution:**
1.  **Check the command prompt window**: Look for any error messages in the black command prompt window that opened when you ran the script.
2.  **Ensure all files are in the same folder**: The `start.bat` file must be in the same directory as `index.html` and all the other application files.
