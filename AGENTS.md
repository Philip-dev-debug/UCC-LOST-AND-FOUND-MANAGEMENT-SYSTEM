# Project guidance

This repository is a browser-based React + TypeScript web application built with Vite. It is not an Expo or React Native project.

- Use semantic HTML and responsive CSS in `src/web/`; keep app state and sample data in `src/context/` and `src/data/`.
- Use React Router for browser navigation and `lucide-react` for icons.
- Keep the app frontend-only. Reports and claims are demo data stored in the user's browser; never represent client-side checks as production authentication or authorization.
- Run `npm run build` to type-check and create the production web bundle.
- Run `npm run dev` to start the local development server.
