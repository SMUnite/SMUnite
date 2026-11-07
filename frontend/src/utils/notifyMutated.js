// dispatch after any mutation so notifications refresh
export const notifyMutated = () => window.dispatchEvent(new Event('smunite:mutated'));