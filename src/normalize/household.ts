export interface RawHouseholdInput {
  jobId: string;
  customerPhone: string;
  customerEmail: string;
}

// Groups jobs sharing the same customer_phone or customer_email into a householdId.
export function groupHouseholds(jobs: RawHouseholdInput[]): Map<string, string> {
  const parent = new Map<string, string>();

  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) {
      root = parent.get(root) ?? root;
    }
    let curr = id;
    while (curr !== root) {
      const next = parent.get(curr) ?? root;
      parent.set(curr, root);
      curr = next;
    }
    return root;
  };

  const union = (a: string, b: string): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) {
      parent.set(rb, ra);
    }
  };

  for (const job of jobs) {
    parent.set(job.jobId, job.jobId);
  }

  const byPhone = new Map<string, string>();
  const byEmail = new Map<string, string>();

  for (const job of jobs) {
    const phone = job.customerPhone.replace(/\D/g, '');
    if (phone) {
      const existing = byPhone.get(phone);
      if (existing) union(existing, job.jobId);
      else byPhone.set(phone, job.jobId);
    }

    const email = job.customerEmail.trim().toLowerCase();
    if (email) {
      const existing = byEmail.get(email);
      if (existing) union(existing, job.jobId);
      else byEmail.set(email, job.jobId);
    }
  }

  const result = new Map<string, string>();
  for (const job of jobs) {
    result.set(job.jobId, `HH_${find(job.jobId)}`);
  }
  return result;
}
