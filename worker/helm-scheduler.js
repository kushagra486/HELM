const tick = async (env) => {
  if (!env.HELM_URL || !env.CRON_SECRET) throw new Error("Scheduler not configured: set HELM_URL and CRON_SECRET");
  const url = `${env.HELM_URL.replace(/\/+$/, "")}/api/cron/check`;
  let status = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
      if (res.ok) return;
      status = res.status;
      if (status === 401 || status === 403 || status === 404) break;
    } catch {
      status = 0;
    }
  }
  throw new Error(`Helm check failed: HTTP ${status || "no response"}`);
};
var src_default = { async scheduled(_e, env) {
  await tick(env);
} };
export {
  src_default as default,
  tick
};
