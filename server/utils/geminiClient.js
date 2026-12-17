async function generateWithRetry(ai, params, { maxRetries = 2 } = {}) {
  const primaryModel =
    params.model || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const fallbackModels = [primaryModel, "gemini-3.5-flash", "gemini-2.5-flash-lite"].filter(
    (m, i, arr) => Boolean(m) && arr.indexOf(m) === i
  );

  let lastError = null;

  for (const model of fallbackModels) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await ai.models.generateContent({
          ...params,
          model,
        });
      } catch (err) {
        lastError = err;
        const status = err?.status;
        // Retry transient 503/429 on same model
        if ((status === 503 || status === 429) && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
          continue;
        }
        // Try next fallback model on 404/503/429
        if (status === 404 || status === 503 || status === 429) {
          break;
        }
        throw err;
      }
    }
  }

  throw lastError;
}

module.exports = { generateWithRetry };
