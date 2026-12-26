import { isRunning as isJobRunning, type JobStatus } from '@/shared/lib/job-status';
import { ACCESS_STATUS } from '@/shared/repos/types';
import { ROLE } from '@/shared/workspaces/types';
import type { OnboardingStatus } from './types';

export const STEPS = [
  { slug: 'github', label: 'GitHub' },
  { slug: 'jira', label: 'Jira' },
  { slug: 'indexing', label: 'Indexing' },
] as const;

export type StepSlug = (typeof STEPS)[number]['slug'];

/**
 * Where onboarding should resume, or null once it's done: the dashboard shows an index still running.
 * Jira is optional, so a skipped Jira counts as done; only admins connect it.
 */
export function currentStep(status: OnboardingStatus, jiraSkipped: boolean): StepSlug | null {
  if (!status.github.authorized || status.github.repos.length === 0) {
    return 'github';
  }
  if (!status.jira.project && !jiraSkipped && status.role !== ROLE.member) {
    return 'jira';
  }
  return hasReachableRepo(status) ? null : 'indexing';
}

/** The dashboard has a repo to open, indexed or not. */
export function hasReachableRepo(status: OnboardingStatus): boolean {
  return status.github.repos.some((repo) => {
    return repo.access_status === ACCESS_STATUS.active;
  });
}

export function stepIndex(slug: string | undefined): number {
  const index = STEPS.findIndex((step) => {
    return step.slug === slug;
  });
  return index === -1 ? 0 : index;
}

/** Still working in the background, so the status is worth polling. */
export function isRunning(
  status: { parse_status?: JobStatus; sync_status?: JobStatus } | null | undefined,
): boolean {
  return isJobRunning(status?.parse_status ?? status?.sync_status);
}
