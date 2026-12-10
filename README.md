# LaLunaEditor

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.6.

## Development server

To start the Angular app and its API server together, run:

```bash
npm run dev
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

Set `GEMINI_API_KEY` in the shell before starting the development server if you want to use AI-generated design suggestions. The development proxy forwards `/api` requests to the local Node server on port `3000`.

## Gemini API and deployment

Gemini requests are sent through the included Node server. Set `GEMINI_API_KEY` as a secret environment variable in the hosting provider's server settings. Do not put the key in Angular files, browser storage, or a committed `.env` file. The designer uses the shared server-side key and does not need to receive it.

Build and run the production server with:

```bash
npm run build
npm start
```

The server listens on `PORT` (default `3000`) and serves the Angular build along with `/api/gemini` for design suggestions and `/api/gemini-image` for generated design artwork. Image generation uses Gemini 2.5 Flash Image and requires that model to be enabled for the configured API key. Deploy this as a Node.js service that supports environment variables and a persistent server process; static-only hosting cannot safely keep the Gemini key private. Protect the Gemini key with API restrictions and usage limits in Google AI Studio/Google Cloud because all visitors share its quota and billing.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
