import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

test("startup requires a non-empty TODO_MCP_TOKEN", async () => {
  for (const value of [undefined, ""]) {
    const env = { ...process.env, TODO_MCP_TOKEN: value };
    if (value === undefined) delete env.TODO_MCP_TOKEN;
    const server = spawn(process.execPath, [fileURLToPath(new URL("../dist/server.js", import.meta.url))], {
      env,
      stdio: "ignore",
    });
    const [code] = await once(server, "exit");
    assert.notEqual(code, 0);
  }
});

test("HTTP todo tools support CRUD and reject invalid requests", { timeout: 10000 }, async (t) => {
  const client = new Client({ name: "todo-test", version: "1.0.0" });
  const server = spawn(process.execPath, [fileURLToPath(new URL("../dist/server.js", import.meta.url))], {
    env: { ...process.env, PORT: "0", TODO_MCP_TOKEN: "anything" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const lines = createInterface({ input: server.stdout });
  t.after(async () => {
    try {
      await client.close();
    } finally {
      lines.close();
      server.kill();
    }
  });
  const [line] = await once(lines, "line", { signal: t.signal });
  const listening = /^Listening on port (\d+)$/.exec(line);
  assert.ok(listening, line);
  const endpoint = new URL(`http://127.0.0.1:${listening[1]}/mcp`);
  assert.equal((await fetch(new URL("/", endpoint))).status, 404);
  assert.equal((await fetch(endpoint)).status, 405);
  assert.equal((await fetch(endpoint, { headers: { Origin: "https://example.com" } })).status, 403);
  await client.connect(new StreamableHTTPClientTransport(endpoint));

  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(({ name }) => name).sort(), [
    "add_todo", "edit_todo", "get_todo", "list_todos", "remove_todo",
  ]);
  const call = (name, args = {}) => client.callTool({ name, arguments: args });
  assert.deepEqual((await call("list_todos")).structuredContent, { todos: [] });
  assert.equal((await call("add_todo", { title: " " })).isError, true);

  const { todo } = (await call("add_todo", { title: " Buy milk " })).structuredContent;
  const id = todo.id;
  assert.deepEqual(todo, { id, title: "Buy milk", completed: false });
  assert.deepEqual((await call("get_todo", { id })).structuredContent, { todo });
  const { todo: second } = (await call("add_todo", { title: "Read a book" })).structuredContent;
  assert.notEqual(id, second.id);
  assert.deepEqual((await call("list_todos")).structuredContent, { todos: [todo, second] });

  assert.equal((await call("edit_todo", { id })).isError, true);
  assert.deepEqual((await call("edit_todo", { id, completed: true })).structuredContent, {
    todo: { ...todo, completed: true },
  });
  assert.deepEqual(
    (await call("edit_todo", { id, title: "Buy oat milk", completed: false })).structuredContent,
    { todo: { id, title: "Buy oat milk", completed: false } },
  );
  assert.deepEqual((await call("remove_todo", { id })).structuredContent, { id });
  assert.equal((await call("get_todo", { id })).isError, true);
  assert.equal((await call("edit_todo", { id, title: "Gone" })).isError, true);
  assert.equal((await call("remove_todo", { id })).isError, true);
  assert.deepEqual((await call("list_todos")).structuredContent, { todos: [second] });
});
