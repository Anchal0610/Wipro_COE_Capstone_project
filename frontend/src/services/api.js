export async function getStatus(service){const response=await fetch(`/api/${service}/status`);if(!response.ok)throw new Error(`HTTP ${response.status}`);return response.json();}
