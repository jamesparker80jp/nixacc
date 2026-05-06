export function getPricingColor(type: string) {
  switch (type) {
    case "free": return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/25";
    case "freemium": return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/25";
    case "paid": return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/25";
    case "open-source": return "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-400 dark:border-violet-500/25";
    default: return "bg-muted text-muted-foreground";
  }
}

export function formatPricingLabel(type: string) {
  switch (type) {
    case "free": return "Free";
    case "freemium": return "Freemium";
    case "paid": return "Paid";
    case "open-source": return "Open Source";
    default: return type;
  }
}

export function getStatusColor(status: string) {
  switch (status) {
    case "waitlist": return "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/20 dark:text-orange-400 dark:border-orange-500/30";
    case "beta":
    case "research": return "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/20 dark:text-purple-400 dark:border-purple-500/30";
    default: return "";
  }
}

export function formatStatusLabel(status: string) {
  switch (status) {
    case "waitlist": return "Waitlist";
    case "beta": return "Beta";
    case "research": return "Research Preview";
    default: return "";
  }
}
