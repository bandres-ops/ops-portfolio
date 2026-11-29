const probeRedis = async (client, timeoutMs = 2_000) => {
  if (!client.isReady) throw new Error('Redis not ready');
  const reply = await client.withAbortSignal(AbortSignal.timeout(timeoutMs)).ping();
  if (reply !== 'PONG') throw new Error('Invalid Redis health response');
};

module.exports = { probeRedis };
