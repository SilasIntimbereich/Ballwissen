const normalizeName = value => String(value ?? "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

const identity = player => {
  const number = Number(player?.number);
  const name = normalizeName(player?.name);
  return Number.isInteger(number) && number > 0 && name
    ? number + "|" + name
    : null;
};

/**
 * Preserve manually reviewed tournament metadata only when both the
 * normalized player name and shirt number still match the imported row.
 */
export function preserveExistingPlayerMetadata(importedPlayers, existingPlayers) {
  const existingByIdentity = new Map(
    existingPlayers.map(player => [identity(player), player]).filter(([key]) => key !== null)
  );

  return importedPlayers.map(player => {
    const key = identity(player);
    const previous = key === null ? null : existingByIdentity.get(key);
    if (!previous) return { ...player };

    return {
      ...player,
      position: previous.position || player.position,
      club: previous.club ?? null,
      ...(Array.isArray(previous.aliases) ? { aliases: [...previous.aliases] } : {})
    };
  });
}
