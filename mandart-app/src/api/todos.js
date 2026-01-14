// src/api/todos.js
import { request } from "./_client";

export const getTodos = () => request("/todos");
export const createTodo = (text) => request("/todos", { method: "POST", body: { text } });
export const updateTodo = (id, patch) => request(`/todos/${id}`, { method: "PUT", body: patch });
export const deleteTodo = (id) => request(`/todos/${id}`, { method: "DELETE" });
