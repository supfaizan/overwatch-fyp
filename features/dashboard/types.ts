import type { JobStatus } from '@/shared/lib/job-status';
import type { Edge, Node } from '@xyflow/react';

// mirrors the backend schemas (app/graph)

/** `Repository` is the root of the tree: always drawn and always open. */
export type NodeLabel =
  | 'Repository'
  | 'Module'
  | 'File'
  | 'Symbol'
  | 'Package'
  | 'Route'
  | 'Channel';

export type EdgeType =
  | 'IMPORTS'
  | 'USES_PACKAGE'
  | 'CALLS'
  | 'RENDERS'
  | 'EXTENDS'
  | 'IMPLEMENTS'
  | 'HANDLES'
  | 'REQUESTS'
  | 'SENDS'
  | 'RECEIVES';

export type ViewNode = {
  id: string;
  name: string;
  label: NodeLabel;
  /** finer than the label: `module` / `external` / `routes`, or a symbol's `function` / `class` */
  kind: string | null;
  /** a file's path, or the file a symbol is defined in */
  path: string | null;
  /** where a symbol sits in its file */
  start_line: number | null;
  end_line: number | null;
  depth: number;
  file_count: number;
  definition_count: number;
  /** what opening it would reveal */
  child_count: number;
  language: string | null;
  parent_id: string | null;
  expandable: boolean;
  expanded: boolean;
};

export type ViewEdge = {
  source: string;
  target: string;
  type: EdgeType;
  weight: number;
  collapsed: boolean;
};

/** The children of an open folder there was no room to draw; opening it draws the rest. */
export type Overflow = {
  id: string;
  container_id: string;
  container_name: string;
  shown: number;
  hidden: number;
};

export type GraphView = {
  repo_full_name: string;
  parse_status: JobStatus;
  graph_version: string | null;
  nodes: ViewNode[];
  edges: ViewEdge[];
  containment: { parent: string; child: string }[];
  overflows: Overflow[];
  expanded: {
    id: string;
    name: string;
    label: NodeLabel;
    kind: string | null;
    path: string | null;
    parent_id: string | null;
  }[];
  /** a cap cut the result short */
  truncated: boolean;
};

export type ViewOptions = {
  node_labels: NodeLabel[];
  edge_types: EdgeType[];
  granularities: ('module' | 'file' | 'symbol')[];
  /** children one folder shows before the rest are gathered behind an overflow marker */
  page_size: number;
  max_nodes: number;
  max_expanded: number;
  /** whether the backend answers blast radius requests; absent from one that predates it */
  blast_radius_enabled?: boolean;
};

export type ViewQuery = { expand: string[]; reveal: string[] };

/** A file likely to need changing with the one asked about, and why. */
export type BlastRadiusFile = {
  path: string;
  /** 0..1: the share of the asked file's commits that changed this one too */
  together_share: number;
  co_changes: number;
  co_changed_last: string | null;
  /** 1 tied in code directly, 2 through one other file, null not tied */
  code_steps: 1 | 2 | null;
  code_ties: number;
  /** 0..1 code likeness */
  similarity: number | null;
  /** plain-English reasons, ready to show */
  reasons: string[];
  /** the diagram has it (code the indexer read), so it can be shown there; not a config file or lockfile */
  on_diagram: boolean;
};

export type BlastRadius = {
  repo_full_name: string;
  path: string;
  /** which ranking ordered `files` */
  ranked_by: 'rules' | 'model';
  /** the commits the history counts rest on; 0 while the first count runs */
  history_commits: number;
  /** the commits that changed `path` */
  file_commits: number;
  files: BlastRadiusFile[];
};

/** `tint` is its top-level folder's colour (lib/appearance moduleTints). */
export type GraphFlowNode = Node<ViewNode & { tint: string }, 'graphNode'>;
export type OverflowFlowNode = Node<Overflow, 'overflow'>;
export type CanvasNode = GraphFlowNode | OverflowFlowNode;

/** Several relationships between one pair of nodes, drawn as one line that names them all. */
export type RelationEdge = Edge<{ types: EdgeType[]; weight: number; collapsed: boolean }>;

/** A view laid out for the canvas. */
export type Canvas = {
  view: GraphView;
  nodes: CanvasNode[];
  edges: RelationEdge[];
};
