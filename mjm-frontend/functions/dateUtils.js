/**
 * Espejo CommonJS de `calculateNextRoutineDate` de `src/utils/metrologyCore.js`
 * para uso exclusivo en Cloud Functions (sin importar ESM).
 */
function calculateNextRoutineDate(startDateStr, freqMonths = 12) {
  if (!startDateStr) return null;
  try {
    let year;
    let month;
    let day;
    if (typeof startDateStr === "string") {
      const cleanStr = startDateStr.split("T")[0];
      const parts = cleanStr.split("-").map(Number);
      if (parts.length === 3 && !parts.some(Number.isNaN)) {
        [year, month, day] = parts;
      } else {
        const d = new Date(startDateStr);
        if (Number.isNaN(d.getTime())) return null;
        year = d.getFullYear();
        month = d.getMonth() + 1;
        day = d.getDate();
      }
    } else if (startDateStr instanceof Date) {
      if (Number.isNaN(startDateStr.getTime())) return null;
      year = startDateStr.getFullYear();
      month = startDateStr.getMonth() + 1;
      day = startDateStr.getDate();
    } else if (typeof startDateStr === "object" && typeof startDateStr.seconds === "number") {
      const d = new Date(startDateStr.seconds * 1000);
      year = d.getFullYear();
      month = d.getMonth() + 1;
      day = d.getDate();
    } else {
      const d = new Date(startDateStr);
      if (Number.isNaN(d.getTime())) return null;
      year = d.getFullYear();
      month = d.getMonth() + 1;
      day = d.getDate();
    }

    const freq = Number(freqMonths) || 12;
    const nextTargetMonth = month - 1 + freq;
    const nextDate = new Date(year, nextTargetMonth, day);
    if (nextDate.getDate() !== day) {
      nextDate.setDate(0);
    }
    const y = nextDate.getFullYear();
    const m = String(nextDate.getMonth() + 1).padStart(2, "0");
    const dVal = String(nextDate.getDate()).padStart(2, "0");
    return `${y}-${m}-${dVal}`;
  } catch (_) {
    return null;
  }
}

module.exports = { calculateNextRoutineDate };
