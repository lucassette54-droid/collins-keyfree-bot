// Cloudflare staging-only probe. This is NOT a production license API.
export default {
  async fetch(request, env) {
    const headers = {"Content-Type": "application/json; charset=utf-8", "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff"};
    const path = new URL(request.url).pathname;
    if (request.method === "GET" && path === "/health") {
      try {
        const found = await env.DB.prepare("SELECT value FROM schema_meta WHERE key = ?").bind("version").first();
        if (!found) throw new Error("schema_meta missing");
        return new Response(JSON.stringify({ok:true,service:"collins-license-staging",databaseConfigured:true,schemaVersion:found.value,production:false}),{status:200,headers});
      } catch {
        return new Response(JSON.stringify({ok:false,error:"DATABASE_NOT_READY",production:false}),{status:503,headers});
      }
    }
    return new Response(JSON.stringify({ok:false,error:"STAGING_ONLY",message:"Migração Collins em teste. Login e keys ainda utilizam os serviços atuais.",production:false}),{status:503,headers});
  }
};
