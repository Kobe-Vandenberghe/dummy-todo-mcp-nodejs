import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { z } from "zod";

type Todo = {
  id: string;
  title: string;
  completed: boolean;
};

const todos = new Map<string, Todo>();
const titleSchema = z.string().trim().min(1);
const idSchema = z.uuid();

function result(data: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function missingTodo(id: string): CallToolResult {
  return {
    content: [{ type: "text", text: `Todo ${id} was not found.` }],
    isError: true,
  };
}

function createTodoServer(): McpServer {
  const server = new McpServer({ name: "todo-mcp", version: "1.0.0" });

  server.registerTool(
    "add_todo",
    { description: "Add a todo.", inputSchema: { title: titleSchema } },
    ({ title }) => {
      const todo = { id: randomUUID(), title, completed: false };
      todos.set(todo.id, todo);
      return result({ todo });
    },
  );

  server.registerTool(
    "remove_todo",
    { description: "Remove a todo by ID.", inputSchema: { id: idSchema } },
    ({ id }) => todos.delete(id) ? result({ id }) : missingTodo(id),
  );

  server.registerTool(
    "get_todo",
    { description: "Get a todo by ID.", inputSchema: { id: idSchema } },
    ({ id }) => {
      const todo = todos.get(id);
      return todo ? result({ todo }) : missingTodo(id);
    },
  );

  server.registerTool(
    "list_todos",
    { description: "List all todos in creation order.", inputSchema: {} },
    () => result({ todos: [...todos.values()] }),
  );

  server.registerTool(
    "edit_todo",
    {
      description: "Change a todo's title, completion status, or both.",
      inputSchema: {
        id: idSchema,
        title: titleSchema.optional(),
        completed: z.boolean().optional(),
      },
    },
    ({ id, title, completed }) => {
      if (title === undefined && completed === undefined) {
        return {
          content: [{ type: "text", text: "Provide a title or a completion status." }],
          isError: true,
        };
      }

      const todo = todos.get(id);
      if (!todo) return missingTodo(id);

      todo.title = title ?? todo.title;
      todo.completed = completed ?? todo.completed;
      return result({ todo });
    },
  );

  return server;
}

if (!process.env.TODO_MCP_TOKEN) {
  throw new Error("TODO_MCP_TOKEN must be set to a non-empty string.");
}

const port = Number(process.env.PORT ?? 3000);
const httpServer = createServer(async (request, response) => {
  if (request.url?.split("?")[0] !== "/mcp") {
    response.writeHead(404).end();
    return;
  }
  if (request.headers.origin !== undefined) {
    response.writeHead(403).end();
    return;
  }
  if (request.method !== "POST") {
    response.writeHead(405, { Allow: "POST" }).end();
    return;
  }

  const server = createTodoServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  response.once("close", () => {
    void server.close().catch((error: unknown) => console.error(error));
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(request, response);
  } catch (error) {
    console.error(error);
    if (response.headersSent) {
      response.destroy();
    } else {
      response.writeHead(500).end();
    }
  }
});

httpServer.listen(port, "0.0.0.0", () => {
  const address = httpServer.address();
  if (address && typeof address !== "string") {
    console.log(`Listening on port ${address.port}`);
  }
});
