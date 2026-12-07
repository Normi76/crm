import { createContext, useContext } from "react";

export const AuthContext = createContext(null);

export const roleNames = {
  admin: "Administrator",
  sales: "Vertrieb",
  gf: "Geschäftsführung",
  service: "Service",
  reader: "Leser",
  user: "Leser"
};

export function useAuth() {
  return useContext(AuthContext);
}
