# Drive Token Console (GitHub Pages)

A static frontend app that lets you:

- Paste a Google Drive access token
- Get a token from Google Login button (OAuth popup)
- List files from Google Drive
- Upload files to Google Drive
- Download files from Google Drive

## 1) Enable Google Drive API

1. Open Google Cloud Console.
2. Create or select a project.
3. Enable **Google Drive API**.
4. Create OAuth credentials and get an access token with one of these scopes:
   - `https://www.googleapis.com/auth/drive.readonly` (list/download only)
   - `https://www.googleapis.com/auth/drive.file` (upload files created/opened by app)
   - `https://www.googleapis.com/auth/drive` (full Drive access)
5. If you use the **Google Login Token** button, create an OAuth Web Client and add your GitHub Pages URL to **Authorized JavaScript origins**.

## 2) Run locally

Open `index.html` in a browser, or serve with any static server.

## 3) Deploy to GitHub Pages

1. Push files to your repository.
2. In repository settings, enable GitHub Pages for the branch (usually `main`) and root folder.
3. Open the generated Pages URL.

## 4) Notes

- Access token is kept in memory only, not stored in localStorage.
- Expired token returns 401.
- Missing scope returns 403.
- Google Docs/Sheets/Slides are exported to PDF for download.

## 5) How to use Google Login button

1. Put your OAuth Web Client ID into the **Google OAuth Client ID** input.
2. Click **Google Login Token** and finish consent popup.
3. Token will be auto-filled and applied in memory.

## 6) Security warning

Manual token paste is suitable for internal tooling or testing. For production, use Google Identity Services OAuth flow and avoid exposing broad-scope tokens in the frontend.
