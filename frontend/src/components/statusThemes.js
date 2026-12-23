export const STATUS_GRADIENTS = {
  emerald: "from-[#00A884] via-[#00745C] to-[#083D32]",
  ocean: "from-[#0EA5E9] via-[#2563EB] to-[#1E1B4B]",
  sunset: "from-[#F97316] via-[#E11D48] to-[#581C87]",
  violet: "from-[#8B5CF6] via-[#6D28D9] to-[#1E1B4B]",
  rose: "from-[#EC4899] via-[#BE123C] to-[#4C0519]",
  obsidian: "from-[#334155] via-[#0F172A] to-[#020617]",
};

export const STATUS_SWATCH_LIST = Object.entries(STATUS_GRADIENTS).map(([id, cls]) => ({
  id,
  cls,
}));
