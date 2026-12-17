# Required: `TODO_MCP_TOKEN`

Set the `TODO_MCP_TOKEN` environment variable to any non-empty string before starting the application. The application will not start if it is missing or empty. The value is not used for authentication.

# Todo MCP server

A Node.js and TypeScript MCP server with five todo tools. Each server process starts with an empty list and keeps its todos in memory until it exits.

## Setup

With Node.js 20 or later, run:

```sh
npm install
npm run build
```

For deployment, set the root directory to the repository root (`.`) and use
`npm run build:deploy` as the build command. It installs
dependencies from the lockfile and compiles TypeScript. Set the start command to
`node dist/server.js`. The server binds to `0.0.0.0` and uses the `PORT` environment
variable, defaulting to `3000`.

Configure your MCP client to use Streamable HTTP at `http://localhost:3000/mcp`.
For a deployed server, use your host's public HTTPS URL with the same `/mcp` path.

```json
{
  "mcpServers": {
    "todo": {
      "url": "http://localhost:3000/mcp"
    }
  }
}
```

## Tools

| Tool | Arguments | Result |
| --- | --- | --- |
| `add_todo` | `title` | New todo with a generated ID and `completed: false` |
| `remove_todo` | `id` | ID of the removed todo |
| `get_todo` | `id` | Matching todo |
| `list_todos` | None | Todos in creation order |
| `edit_todo` | `id` and at least one of `title` or `completed` | Updated todo |

Use the ID returned by `add_todo` to retrieve, edit, or remove that todo. Titles are trimmed and must contain at least one character. Unknown IDs return a tool error. The server has no accounts or authentication.

Run `npm test` to build the server and exercise all five tools over HTTP with the official MCP client.
