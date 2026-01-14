// src/api/mandalarts.js
import { request } from "./_client";

export const getMandalarts = () => request("/mandalarts");
export const createMandalart = (data) => request("/mandalarts", { method: "POST", body: { data } });
export const updateMandalart = (id, data) => request(`/mandalarts/${id}`, { method: "PUT", body: { data } });
export const deleteMandalart = (id) => request(`/mandalarts/${id}`, { method: "DELETE" });
