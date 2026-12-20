import { createContext, useContext } from "react";

const OrgContext = createContext({ organization: null, role: null });

export function OrgProvider({ value, children }) {
  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg() {
  return useContext(OrgContext);
}