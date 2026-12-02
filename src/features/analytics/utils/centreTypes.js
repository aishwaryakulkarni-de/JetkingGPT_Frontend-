/** Owned vs Franchisee classification from Learning_Centres_Classification.xlsx */

export const CENTRE_TYPE_BY_ID = {
  "1": "Owned",       // Laxminagar
  "58": "Owned",      // New Vashi
  "25": "Owned",      // Bhawanipore
  "20": "Owned",      // Maninagar
  "390": "Owned",     // New Dadar
  "401": "Owned",     // Khar
  "52": "Franchisee", // Borivali
  "34": "Franchisee", // New Kanpur
  "4": "Franchisee",  // Bareilly
  "77": "Franchisee", // Cybercity Gurgaon
  "27": "Franchisee", // Bhubaneshwar
  "3": "Franchisee",  // Vikas Puri
  "48": "Franchisee", // Nagpur Mahal
  "394": "Franchisee", // Mohali
  "30": "Franchisee", // Kochi
  "59": "Franchisee", // Azadpur
  "393": "Franchisee", // Ghaziabad
  "13": "Franchisee", // Vasai Road
  "32": "Franchisee", // Lucknow Station Road
  "10": "Franchisee", // Gurgaon
  "72": "Franchisee", // New JM Road
  "54": "Franchisee", // Thane
  "63": "Franchisee", // New South Ex
  "6": "Franchisee",  // New Indore
  "15": "Franchisee", // Swargate
  "90": "Franchisee", // Gwalior
  "66": "Franchisee", // Wakad
  "385": "Franchisee", // New Noida
  "369": "Franchisee", // Bhopal MP Nagar
  "24": "Franchisee", // Dhanbad
  "43": "Franchisee", // Jammu
  "8": "Franchisee",  // Faridabad
  "5": "Franchisee",  // Prayagraj
  "11": "Franchisee", // Chandigarh
  "384": "Franchisee", // New Ameerpeth
  "29": "Franchisee", // Marathalli
  "395": "Franchisee", // Wardha
  "21": "Franchisee", // Shivajinagar
  "57": "Franchisee", // Balasore
  "23": "Franchisee", // Rajajinagar
  "56": "Franchisee", // Durg
  "37": "Franchisee", // Kukatpally
  "71": "Franchisee", // Varanasi
};

export function classifyCentre(branch) {
  return CENTRE_TYPE_BY_ID[String(branch?.id)] || "";
}

export function filterBranchesByType(branches, centreType) {
  if (!centreType) return branches || [];
  return (branches || []).filter((b) => classifyCentre(b) === centreType);
}

/** IDs to send to dashboard APIs for the current type + selected centres. */
export function effectiveCentreIds(allBranches, selected, centreType) {
  if (selected && selected.length) {
    return selected.map((v) => String(v));
  }
  if (!centreType) return [];
  return filterBranchesByType(allBranches, centreType).map((b) => String(b.id));
}

export function centreTypeLabel(centreType, selectedCount) {
  if (selectedCount) {
    return `${selectedCount} Centre${selectedCount > 1 ? "s" : ""} Selected`;
  }
  if (centreType === "Owned") return "Owned Centres";
  if (centreType === "Franchisee") return "Franchisee Centres";
  return "All Centres";
}
