'use client';

import Banner from '@/shared/components/banner';
import Button from '@/shared/components/button';
import GithubMark from '@/shared/components/github-mark';
import Skeleton from '@/shared/components/skeleton';
import StatusTag from '@/shared/components/status-tag';
import { isRunning, JOB_STATUS } from '@/shared/lib/job-status';
import { useInstallations } from '@/shared/repos/hooks';
import IndexProgress from '@/shared/repos/index-progress';
import { ACCESS_STATUS } from '@/shared/repos/types';
import { useRouter } from 'next/navigation';
import { useOnboardingStatus, useReindexRepo } from '../hooks';
import { hasReachableRepo } from '../steps';
import type { OnboardingRepo } from '../types';
import StepCard from './step-card';

export default function IndexingStep() {
  const router = useRouter();
  const status = useOnboardingStatus();

  return (
    <StepCard
      title="Indexing your code"
      description="We're reading the repository and building its architecture graph. Large repositories take a few minutes, and it keeps going in the background, so there's no need to wait here."
      actions={
        <Button
          variant="primary"
          disabled={!status.data || !hasReachableRepo(status.data)}
          onClick={() => {
            return router.push('/dashboard');
          }}
        >
          Go to dashboard
        </Button>
      }
    >
      {status.isPending
        ? <Skeleton className="h-12 w-full" />
        : (
          <ul className="flex flex-col gap-3">
            {status.data?.github.repos.map((repo) => {
              return (
                <RepoProgress
                  key={repo.repo_full_name}
                  repo={repo}
                  updatedAt={status.dataUpdatedAt}
                />
              );
            })}
          </ul>
        )}
    </StepCard>
  );
}

function RepoProgress({ repo, updatedAt }: { repo: OnboardingRepo; updatedAt: number }) {
  const reindex = useReindexRepo();
  const files = repo.graph_stats?.files;

  return (
    <li className="flex flex-col gap-2 rounded-md border border-border p-3 text-sm">
      <div className="flex items-center gap-3">
        <GithubMark className="text-muted" />
        <span className="flex-1 truncate font-medium">{repo.repo_full_name}</span>
        {repo.parse_status === JOB_STATUS.done && typeof files === 'number' && (
          <span className="text-muted">{files} files</span>
        )}
        <StatusTag status={repo.parse_status} />
      </div>
      {isRunning(repo.parse_status) && (
        <IndexProgress
          repoFullName={repo.repo_full_name}
          progress={repo.progress}
          firstIndex={!repo.graph_stats}
          updatedAt={updatedAt}
        />
      )}
      {repo.access_status !== ACCESS_STATUS.active ? <AccessLost /> : (
        repo.parse_status === JOB_STATUS.failed && (
          <Banner
            // stopped on purpose is not an error
            type={repo.index_cancelled ? 'info' : 'error'}
            action={
              <Button
                size="sm"
                loading={reindex.isPending}
                onClick={() => {
                  return reindex.mutate(repo.repo_full_name);
                }}
              >
                {repo.index_cancelled ? 'Index again' : 'Retry'}
              </Button>
            }
          >
            {repo.index_cancelled
              ? 'Indexing was stopped before it finished.'
              : `Indexing failed${repo.parse_error ? `: ${repo.parse_error}` : '.'}`}
          </Banner>
        )
      )}
    </li>
  );
}

function AccessLost() {
  const installations = useInstallations();
  return (
    <Banner
      type="warning"
      action={installations.data && (
        <Button size="sm" asChild>
          <a href={installations.data.install_url} target="_blank" rel="noopener noreferrer">
            Fix on GitHub
          </a>
        </Button>
      )}
    >
      The GitHub App lost access to this repository. Add it back to keep it in sync.
    </Banner>
  );
}
