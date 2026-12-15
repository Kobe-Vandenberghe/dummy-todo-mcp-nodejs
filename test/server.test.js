import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("todo tools support CRUD and reject invalid requests", async (t) => {
  const client = new Client({ name: "todo-test", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL("../dist/server.js", import.meta.url))],
  });
  t.after(() => client.close());
  await client.connect(transport);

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
