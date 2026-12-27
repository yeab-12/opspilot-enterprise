import { Check } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useAppStore } from '../../store/useAppStore';

const PLANS = [
  {
    name: 'Starter',
    audience: 'For early-stage teams',
    price: '$0',
    cadence: 'per month',
    limits: [
      'Up to 3 active projects',
      '5 team members',
      'Basic incident tracking',
      '7-day activity history',
    ],
  },
  {
    name: 'Pro',
    audience: 'For scaling operations',
    price: '$49',
    cadence: 'per org / month',
    featured: true,
    limits: [
      'Unlimited projects & tasks',
      'Up to 50 team members',
      'Full RBAC & audit timeline',
      'Real-time WebSocket alerts',
      'CSV & printable reports',
    ],
  },
  {
    name: 'Enterprise',
    audience: 'For global organizations',
    price: 'Custom',
    cadence: 'annual billing',
    limits: [
      'Unlimited organizations & seats',
      'Dedicated Cloud SQL region',
      'Custom SLA escalation policies',
      'Priority security reviews',
    ],
  },
];

export function UpgradeModal() {
  const open = useAppStore((s) => s.upgradeOpen);
  const setOpen = useAppStore((s) => s.setUpgradeOpen);
  const addToast = useAppStore((s) => s.addToast);

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Workspace Plans & Capacity"
      description="Compare OpsPilot Enterprise tiers and operational limits."
      maxWidthClass="max-w-3xl"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PLANS.map((plan) => (
          <div
            key={plan.name}
            className={`flex flex-col rounded-2xl border p-5 ${
              plan.featured
                ? 'border-[#635BFF] bg-indigo-50/40 dark:bg-indigo-500/10'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {plan.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {plan.audience}
              </p>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {plan.price}
              </span>
              <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400">
                {plan.cadence}
              </span>
            </div>
            <ul className="mt-5 flex-1 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              {plan.limits.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => {
                addToast(
                  plan.featured ? 'Current workspace tier' : 'Plan inquiry noted',
                  plan.featured
                    ? 'Your workspace is running with Pro capabilities.'
                    : `Contact sales for ${plan.name} provisioning.`,
                  'info'
                );
                setOpen(false);
              }}
              className={`mt-5 w-full rounded-xl py-2 text-xs font-semibold transition-colors ${
                plan.featured
                  ? 'bg-[#635BFF] text-white hover:bg-[#5248E5]'
                  : 'border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {plan.featured ? 'Active Plan' : `Select ${plan.name}`}
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
