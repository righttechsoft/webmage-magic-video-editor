# Security

If you find a security problem (for example a way the recorder could leak a saved login, or a key ending up in a log), please report it privately: open the repository's **Security** tab and choose **Report a vulnerability**. Please don't open a public issue for it.

This project is provided as is, so we can't promise a fix or a timeline, but we do read every report.

## Keeping your own keys safe

- API keys belong only in `.env`, which is gitignored. Never put them in `plan.json`, `recording.json` or a script.
- Saved browser logins in `projects/<name>/auth/` are credentials too. They're gitignored; don't share them.
