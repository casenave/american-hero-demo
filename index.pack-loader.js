/* Reassemble the exported PCK using Godot's public Web Engine API. */
async function startSplitGame(engine, config, parts, options) {
    const total = parts.reduce((sum, part) => sum + part.size, 0);
    const pack = new Uint8Array(total);
    const progress = options.onProgress || (() => {});
    let offset = 0;
    for (const part of parts) {
        const response = await fetch(part.name);
        if (!response.ok || !response.body) {
            throw new Error("Failed loading " + part.name + " (" + response.status + ")");
        }
        const reader = response.body.getReader();
        const end = offset + part.size;
        try {
            for (;;) {
                const {done, value} = await reader.read();
                if (done) break;
                if (offset + value.byteLength > end) {
                    throw new Error("Invalid size for " + part.name);
                }
                pack.set(value, offset);
                offset += value.byteLength;
                progress(offset, total);
            }
            if (offset !== end) {
                throw new Error("Incomplete download: " + part.name);
            }
        } catch (error) {
            await reader.cancel().catch(() => {});
            throw error;
        } finally {
            reader.releaseLock();
        }
    }

    // startGame() would fetch the original PCK again. Use the supported manual
    // startup sequence instead; retain the original shell's error handling.
    progress(0, 0);
    const packName = config.mainPack || config.executable + ".pck";
    await engine.init(config.executable);
    await engine.preloadFile(pack.buffer, packName);
    return engine.start({
        ...options,
        args: ["--main-pack", packName, ...(config.args || [])],
    });
}
