import {
  getAccessToken
} from "../auth/msal";

async function request(path, options = {}) {
  const token = await getAccessToken();

  const response = await fetch(`/api${path}`, {
    ...options,

    headers: {
      "Content-Type": "application/json",
      ...options.headers,
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    const data = await response.json()
      .catch(() => ({}));

    throw new Error(
      data.error ||
      `API-Fehler: HTTP ${response.status}`
    );
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

export const api = {
  contactLifecycle:(path="",method="GET",data)=>request("/contacts/lifecycle"+path,{method,cache:"no-store",...(method==="GET"?{signal:AbortSignal.timeout(20000)}:{}),...(data===undefined?{}:{body:JSON.stringify(data)})}),
  prospects:async(path="",method="GET",data)=>{
    const signal=method==="GET"?AbortSignal.timeout(20000):undefined;
    try{return await request("/prospects"+path,{method,cache:"no-store",...(signal?{signal}:{}),...(data===undefined?{}:{body:JSON.stringify(data)})});}
    catch(error){if(signal?.aborted)throw new Error("Interessentenabfrage: API antwortet nicht rechtzeitig (20 Sekunden).");throw error;}
  },
  suppliers:(path="",method="GET",data)=>request("/suppliers"+path,{method,cache:"no-store",...(data===undefined?{}:{body:JSON.stringify(data)})}),
  outlookContacts:(path="",method="GET",data)=>request("/outlook-contacts"+path,{method,cache:"no-store",...(data===undefined?{}:{body:JSON.stringify(data)})}),
  getLoginHistory:()=>request("/login-history",{cache:"no-store"}),
  getPresence:()=>request("/presence",{cache:"no-store"}),
  presence:()=>request("/presence",{method:"POST",cache:"no-store"}),
  getOfferDetail:(number,customer,signal)=>request('/offer-followups/detail?'+new URLSearchParams({number,...(customer?{customer}:{})}),{signal,cache:'no-store'}),
  offerFollowups:(path="",method="GET",data)=>request("/offer-followups"+path,{method,cache:"no-store",...(data===undefined?{}:{body:JSON.stringify(data)})}),
  getCompanyBrand:()=>request("/company-brand",{cache:"no-store"}),
  saveCompanyBrand:data=>request("/company-brand",{method:"PUT",body:JSON.stringify(data)}),
  getModules: () => request("/modules", {cache:"no-store"}),
  saveModule: (key,enabled) => request(`/modules/${key}`, {method:"PUT",body:JSON.stringify({enabled})}),
  campaigns: (path="",method="GET",data) => request("/campaigns"+path,{method,cache:"no-store",...(data===undefined?{}:{body:JSON.stringify(data)})}),
  getCampaigns: () => request("/campaigns", {cache:"no-store"}),
  workplace:(path="",method="GET",data)=>request("/workplace"+path,{method,...(data===undefined?{}:{body:JSON.stringify(data)})}),
  getOfferRules:()=>request("/offer-calculation"),
  saveOfferRules:data=>request("/offer-calculation",{method:"PUT",body:JSON.stringify(data)}),
  visits: (path="",method="GET",data) => request("/visits"+path,{method,...(data===undefined?{}:{body:JSON.stringify(data)})}),
  notifications: () => request("/notifications"),
  readNotification: id => request(`/notifications/${id}/read`,{method:"POST"}),
  readAllNotifications: () => request("/notifications/read-all",{method:"POST"}),
  getTeam: id=>request(`/customer-team/${id}`),
  getTeamUsers: ()=>request('/customer-team/users'),
  saveTeam: (id,data)=>request(`/customer-team/${id}`,{method:'PUT',body:JSON.stringify(data)}),
  getTeamHistory: id=>request(`/customer-team/${id}/history`),
  getMyCustomers: ()=>request('/customer-team/mine'),
  teamPresence: id=>request(`/customer-team/${id}/presence`,{method:'POST'}),
  getServiceCockpit: (filters,signal) => request(`/service-cockpit?${new URLSearchParams(filters)}`,{signal}),
  getCustomerActivity: signal => request("/customer-activity",{signal}),
  refreshCustomerActivity: () => request("/customer-activity/refresh",{method:"POST"}),
  getCustomerActivityDetail: (id,signal) => request(`/customer-activity/${id}`,{signal}),
  getReports: (filters,signal) => request(`/reports?${new URLSearchParams(filters)}`,{signal}),
  lookupPhone: number => request("/phone/lookup", {method:"POST",body:JSON.stringify({number})}),
  refreshDashboardERP: () => request("/dashboard/erp", {method:"POST"}),
  getOpportunities: (filters,signal) => request(`/opportunities?${new URLSearchParams(filters)}`,{signal}),
  getSalesUsers: () => request('/opportunities/users'),
  saveOpportunity: (id,data) => request(id?`/opportunities/${id}`:'/opportunities',{method:id?'PATCH':'POST',body:JSON.stringify(data)}),
  getOpportunityHistory: id => request(`/opportunities/${id}/history`),
  getActivityAuthors: signal => request("/activities/authors",{signal}),
  getActivities: (filters,signal) => request(`/activities?${new URLSearchParams(filters)}`,{signal}),
  saveActivity: (id,data) => request(id ? `/activities/${id}` : '/activities',{method:id?'PATCH':'POST',body:JSON.stringify(data)}),
  deleteActivity: id => request(`/activities/${id}`,{method:'DELETE'}),
  getTasks: (filters, signal) => request(`/tasks?${new URLSearchParams(filters)}`, {signal}),
  getTaskUsers: () => request("/tasks/assignees"),
  createVisitFollowup: data => request("/tasks/visit-followup", {method:"POST",body:JSON.stringify(data)}),
  createTask: data => request("/tasks", {method:"POST",body:JSON.stringify(data)}),
  completeTask: (id,data) => request(`/tasks/${id}/complete`, {method:"POST",body:JSON.stringify(data)}),
  updateTask: (id,data) => request(`/tasks/${id}`, {method:"PATCH",body:JSON.stringify(data)}),
  deleteTask: id => request(`/tasks/${id}`, {method:"DELETE"}),
  getCustomerService: (id, filters, signal) => request(`/customers/${id}/service?${new URLSearchParams(filters)}`, {signal}),
  getCustomerServiceDetails: (id, number, signal) => request(`/customers/${id}/service/details?${new URLSearchParams({number})}`, {signal}),
  getCustomerBusiness: (id, kind, filters, signal) => request(`/customers/${id}/business/${kind}?${new URLSearchParams(filters)}`, { signal }),
  easytecSchedule: () => request('/easytec/schedule'),
  saveEasytecSchedule: data => request('/easytec/schedule',{method:'PUT',body:JSON.stringify(data)}),
  easytecStatus: () => request("/easytec/status"),
  easytecTest: () => request("/easytec/test"),
  easytecPreview: () => request("/easytec/preview"),
  easytecSync: () => request("/easytec/sync", {
    method: "POST",
    body: JSON.stringify({ confirm: true })
  }),

  getUsers: () => request("/users"),
  getRoles: () => request("/roles"),
  getAudit: () => request("/audit"),
  updateUser: (id, data) =>
    request(`/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data)
    }),

  health: () =>
    request("/health"),

  me: () =>
    request("/auth/me"),

  getDashboard: (signal,activityScope="all") =>
    request(`/dashboard?${new URLSearchParams({activityScope})}`, { signal }),

  getCustomers: (signal) =>
    request("/customers", { signal }),

  getCustomer: (id, signal) =>
    request(`/customers/${id}`, { signal }),

  saveContactPosition: (id,data) => request(`/contacts/${id}/position`,{method:"PATCH",body:JSON.stringify(data)}),
  getContactDirectory: (signal) => request("/contacts/directory", { signal }),
  getContacts: (signal) =>
    request("/contacts", { signal }),

  getNotes: (customerId, signal) =>
    request(`/customers/${customerId}/notes`, {
      signal
    }),

  addNote: (customerId, text) =>
    request(`/customers/${customerId}/notes`, {
      method: "POST",
      body: JSON.stringify({ text })
    }),

  deleteNote: (id) =>
    request(`/notes/${id}`, {
      method: "DELETE"
    })
};
