export type ID = string;

export interface ApiErrorShape {
  code?: string;
  message: string;
  details?: unknown;
  retryable?: boolean;
}

export interface ApiEnvelope<T> {
  success?: boolean;
  ok?: boolean;
  data?: T;
  error?: ApiErrorShape | string | null;
  meta?: PageMeta;
}

export interface PageMeta {
  total?: number;
  page?: number;
  pageSize?: number;
}

export interface ProviderStatus {
  activeProviderId: string;
  kind: 'ark-agent-plan' | 'openai-compatible' | 'anthropic-compatible' | 'deterministic' | string;
  label: string;
  protocol: 'openai' | 'anthropic' | 'local' | string;
  source: 'run-override' | 'project' | 'admin-db' | 'env' | 'fallback' | string;
  baseUrl: string;
  model: string | null;
  keyConfigured: boolean;
  keyHint?: string | null;
  multiAgentMode: 'auto' | 'real' | 'deterministic' | string;
  orchestrationMode?: 'multi-agent-real' | 'multi-agent-local' | 'multi-agent-auto' | string;
  negotiationEngine?: 'model-brain-with-rule-fallback' | 'persistent-rule-agents' | string;
  message?: string;
  capabilities: {
    chat: boolean;
    structuredJson: boolean;
    toolCalling: boolean;
    usage: boolean;
  };
}

export interface ProviderPreset {
  id: string;
  kind: string;
  label: string;
  protocol: string;
  baseUrl: string;
  model: string | null;
  docsUrl?: string;
  keyLabel?: string;
  description?: string;
}

export interface ProviderTestRequest {
  kind?: string;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

export interface ProviderTestResult {
  ok: boolean;
  message: string;
  latencyMs?: number;
  model?: string | null;
}

export interface Project {
  id: ID;
  name: string;
  description?: string | null;
  prompt?: string;
  initialPrompt?: string;
  templateId?: string | null;
  templateSelected?: boolean;
  workspaceId?: string;
  status?: 'draft' | 'generating' | 'ready' | 'failed' | string;
  inputMode?: 'build' | 'plan' | string;
  teamMode?: boolean;
  starred?: boolean;
  currentVersionId?: string | null;
  latestVersionNumber?: number | null;
  slug?: string | null;
  queuePaused?: boolean;
  publish?: PublishInfo | null;
  createdAt?: string;
  updatedAt?: string;
  lastOpenedAt?: string | null;
  messages?: Message[];
  workingSpec?: AppSpec | null;
  spec?: AppSpec | null;
  [key: string]: unknown;
}

export interface Message {
  id: ID;
  projectId?: ID;
  clientMessageId?: string | null;
  role: 'user' | 'assistant' | 'system' | 'agent' | string;
  authorAgent?: 'mike' | 'emma' | 'bob' | 'alex' | 'iris' | 'system' | string | null;
  agentRole?: 'mike' | 'emma' | 'bob' | 'alex' | 'iris' | 'system' | string | null;
  kind?: string;
  content: string;
  status?: 'sent' | 'streaming' | 'done' | 'error' | string;
  metadata?: Record<string, unknown> | null;
  metadataJson?: string | null;
  feedback?: string | null;
  createdAt?: string;
}

export interface Run {
  id: ID;
  projectId?: ID;
  messageId?: ID | null;
  triggerMessageId?: ID | null;
  status: 'queued' | 'running' | 'awaiting_approval' | 'succeeded' | 'failed' | 'stopped' | string;
  orchestrationMode?: 'multi-agent-real' | 'multi-agent-auto' | 'multi-agent-local' | 'single-agent' | string;
  generatorMode?: string;
  providerId?: string | null;
  provider?: string | null;
  providerSource?: string | null;
  model?: string | null;
  currentStep?: string | null;
  errorCode?: string | null;
  error?: string | null;
  errorMessage?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface AgentEvent {
  id?: ID;
  runId?: ID;
  sequence: number;
  type: string;
  agent?: string | null;
  agentRole?: string | null;
  title?: string | null;
  message?: string | null;
  data?: Record<string, unknown> | null;
  payload?: Record<string, unknown> | null;
  createdAt?: string;
}

export interface AgentMessage {
  id: ID;
  runId?: ID;
  sequence?: number;
  round?: number;
  fromAgent: string;
  toAgent?: string | null;
  kind?: string;
  topicKey?: string | null;
  proposalId?: ID | null;
  content: string;
  payload?: Record<string, unknown> | null;
  createdAt?: string;
}

export interface AgentProposal {
  id: ID;
  runId?: ID;
  round?: number;
  topicKey?: string;
  authorAgent: string;
  kind?: string;
  status?: string;
  title: string;
  rationale?: string;
  payload?: Record<string, unknown> | null;
  createdAt?: string;
}

export interface AgentCritique {
  id: ID;
  runId?: ID;
  proposalId?: ID;
  reviewerAgent: string;
  verdict: 'approve' | 'block' | 'request_changes' | string;
  severity?: 'info' | 'warning' | 'critical' | string;
  content: string;
  issues?: unknown[];
  suggestedPatch?: Record<string, unknown> | null;
  createdAt?: string;
}

export interface NegotiationSnapshot {
  runId?: ID;
  state?: Record<string, unknown> | null;
  messages?: AgentMessage[];
  proposals?: AgentProposal[];
  critiques?: AgentCritique[];
  [key: string]: unknown;
}

export interface QuestionOption {
  id?: string;
  label: string;
  value?: string;
}

export interface Question {
  id: string;
  title?: string;
  prompt?: string;
  type?: 'single' | 'multiple' | 'text' | 'boolean' | string;
  options?: Array<string | QuestionOption>;
  required?: boolean;
}

export interface AnswerValue {
  questionId: string;
  value: string | string[] | boolean;
}

export interface Interaction {
  id: ID;
  projectId?: ID;
  runId?: ID | null;
  kind: 'question' | 'plan' | 'approval' | string;
  status: 'pending' | 'answered' | 'approved' | 'declined' | 'expired' | 'cancelled' | string;
  title?: string | null;
  prompt?: string | null;
  questions?: Question[];
  schema?: { questions?: Question[]; [key: string]: unknown } | null;
  schemaJson?: string | { questions?: Question[]; [key: string]: unknown } | null;
  response?: Record<string, unknown> | null;
  responseJson?: string | Record<string, unknown> | null;
  answers?: AnswerValue[] | null;
  createdAt?: string;
  answeredAt?: string | null;
}

export interface QueueItem {
  id: ID;
  projectId?: ID;
  messageId?: ID | null;
  clientMessageId?: string | null;
  content: string;
  position: number;
  status: 'queued' | 'sending' | 'sent' | 'failed' | 'paused' | string;
  requestedBy?: string | null;
  lastError?: string | null;
  createdAt?: string;
  updatedAt?: string;
  sentAt?: string | null;
}

export interface VersionDiff {
  appNameChanged?: boolean;
  theme?: Record<string, boolean>;
  pagesAdded?: string[];
  blocksAdded?: string[];
  blocksChanged?: string[];
  entitiesAdded?: string[];
  fieldsAdded?: string[];
  copyPathsChanged?: string[];
  [key: string]: unknown;
}

export interface VersionChangeSummary {
  intent?: string;
  diff?: VersionDiff;
  highlights: string[];
  filesChanged: string[];
}

export interface VersionSummary {
  id: ID;
  versionNumber: number;
  label: string;
  title: string | null;
  description: string | null;
  summary: string | null;
  aiSummary: string | null;
  summaryStatus: 'pending' | 'ready' | 'failed' | 'skipped' | string;
  summaryProvider?: string | null;
  summaryModel?: string | null;
  summaryGeneratedAt?: string | null;
  changeSummary?: VersionChangeSummary | null;
  tag?: string | null;
  thumbnail?: { kind: 'skeleton' | 'url' | string; value: string } | null;
  creator: {
    kind: 'agent' | 'user' | 'system' | string;
    displayName: string;
    agentRole?: string;
  };
  source: 'initial' | 'import' | 'chat' | 'theme' | 'restore' | 'remix' | 'manual' | string;
  parentVersionId?: ID | null;
  restorable: boolean;
  artifactKind?: 'appspec' | 'code' | string;
  codeBuildStatus?: 'none' | 'built' | 'failed' | string;
  createdAt: string;
  spec?: AppSpec;
}

export interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'directory' | string;
  children?: FileNode[];
  language?: string;
  size?: number;
}

export interface FileArtifact {
  name: string;
  path: string;
  type?: 'file' | 'directory' | string;
  children?: FileArtifact[];
  language?: string;
  description?: string;
  size?: number;
  content?: string;
}

export interface PublishCheck {
  id: 'spec-valid' | 'default-page' | 'data-valid' | 'slug' | 'secret-scan' | 'main-flow' | 'schema' | 'version' | 'runtime' | 'persistence' | 'run' | 'security' | string;
  label?: string;
  status: 'pass' | 'warn' | 'warning' | 'fail' | string;
  ok?: boolean;
  message: string;
  detail?: string;
}

export interface PublishCheckReport {
  checks: PublishCheck[];
  canPublish: boolean;
  slug: string;
  spec?: AppSpec;
  versionId?: ID;
  status?: 'unpublished' | 'live' | 'update_available' | string;
  publicUrl?: string;
  publishedSite?: PublishInfo | null;
}

export interface CodeArtifactInfo {
  versionId?: string;
  versionLabel?: string;
  buildStatus: 'none' | 'built' | 'failed' | string;
  buildLog?: string | null;
  buildId?: string | null;
  files: string[];
  previewUrl: string;
}

export interface AgentSkillMount {
  id: string;
  source: string;
  installed: boolean;
  description: string;
  characters: number;
}

export interface AgentSkillEntry {
  agent: string;
  displayName: string;
  skills: AgentSkillMount[];
}

export interface AgentSkillsPayload {
  source: string;
  advisory: string;
  agents: AgentSkillEntry[];
}

export interface ProjectArtifact {
  artifactKind: 'appspec' | 'code' | string;
  spec: AppSpec | null;
  code: CodeArtifactInfo | null;
}

export interface PublicSitePayload {
  site?: PublishInfo;
  spec: AppSpec;
  version?: { id: string; versionNumber: number; label: string };
  artifactKind?: 'appspec' | 'code' | string;
  code?: CodeArtifactInfo | null;
  publishedVersionId?: string;
}

export interface PublishInfo {
  id?: ID;
  projectId?: ID;
  slug?: string;
  status?: 'live' | 'paused' | 'unpublished' | 'update_available' | string;
  url?: string;
  publicUrl?: string;
  title?: string | null;
  description?: string | null;
  category?: string | null;
  showInDiscover?: boolean;
  isPublished?: boolean;
  visibility?: 'public' | 'private-link' | string;
  versionId?: ID;
  publishedVersionId?: ID | null;
  publishedAt?: string | null;
  updatedAt?: string | null;
  viewCount?: number;
  remixCount?: number;
}

export interface PublishRequest {
  slug?: string;
  versionId?: ID;
  title?: string;
  description?: string;
  category?: string;
  coverGradient?: string;
  visibility?: 'public' | 'private-link';
  showInDiscover?: boolean;
}

export interface DiscoverItem {
  slug: string;
  title: string;
  description?: string;
  category?: string;
  coverGradient?: string;
  viewCount?: number;
  remixCount?: number;
  publishedAt?: string;
}

export interface RecordItem {
  id: ID;
  [key: string]: unknown;
}

export interface RecordListResponse {
  items?: RecordItem[];
  data?: RecordItem[];
  records?: RecordItem[];
  meta?: PageMeta;
}

export interface AutomationTemplate {
  id: string;
  name: string;
  description: string;
  trigger: string;
  action: string;
  icon: string;
}

export type WorkspaceAgentMode = 'system' | 'solo' | 'team';

export interface Workspace {
  id: string;
  name: string;
  description: string | null;
  avatarColor: string | null;
  isDefault: boolean;
  agentMode: WorkspaceAgentMode;
  providerRef: string | null;
  model: string | null;
  enabledAgents: string[];
  createdAt: string;
  updatedAt: string;
}

export type AutomationRunScope = 'new_chat' | 'existing_chat';
export type AutomationRepeatUnit = 'hourly' | 'daily' | 'weekly' | 'monthly';
export type AutomationFrequency = 'custom' | AutomationRepeatUnit;
export type AutomationNotifyLevel = 'all' | 'important' | 'none';
export type AutomationRunStatus = 'running' | 'succeeded' | 'failed';

export interface AutomationRunRecord {
  id: string;
  automationId: string;
  status: AutomationRunStatus;
  trigger: 'manual' | 'schedule';
  projectId: string | null;
  agentRunId: string | null;
  messageId: string | null;
  detail: string | null;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface Automation {
  id: string;
  workspaceId: string;
  name: string;
  task: string;
  enabled: boolean;
  runScope: AutomationRunScope;
  projectId: string | null;
  projectName: string | null;
  frequency: AutomationFrequency;
  repeatUnit: AutomationRepeatUnit;
  intervalValue: number;
  timeOfDay: string | null;
  timezone: string;
  notifyLevel: AutomationNotifyLevel;
  scheduleLabel: string;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastStatus: AutomationRunStatus | string | null;
  createdAt: string;
  updatedAt: string;
  runs?: AutomationRunRecord[];
}

export interface AutomationUpsertInput {
  name?: string;
  task: string;
  enabled?: boolean;
  runScope: AutomationRunScope;
  projectId?: string | null;
  workspaceId?: string;
  frequency?: AutomationFrequency;
  repeatUnit: AutomationRepeatUnit;
  intervalValue: number;
  timeOfDay?: string | null;
  timezone: string;
  notifyLevel: AutomationNotifyLevel;
}

export interface VisualBlockStyle {
  radius?: number;
  flow?: 'horizontal' | 'vertical';
  background?: string;
  shadow?: 'none' | 'sm' | 'md' | 'lg';
}

export interface SelectionContext {
  blockId?: string;
  fieldPath?: string;
  selectorLabel?: string;
  rect?: { x: number; y: number; width: number; height: number };
}

export interface AppTheme {
  mode?: 'light' | 'dark' | string;
  brandName: string;
  primaryColor?: string;
  accentColor?: string;
  colors: {
    primary: string;
    accent?: string;
    background?: string;
    surface?: string;
    text?: string;
  };
  fontPreset?: 'inter' | 'rounded' | 'serif' | 'mono' | string;
  font?: 'inter' | 'rounded' | 'serif' | string;
  radius?: number | 'none' | 'sm' | 'md' | 'lg' | 'xl' | string;
  density?: 'compact' | 'comfortable' | string;
}

export interface EntityField {
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'email' | 'phone' | 'url' | 'date' | 'select' | 'boolean' | string;
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  min?: number;
  max?: number;
  defaultValue?: string | number | boolean;
}

export interface EntitySpec {
  name: string;
  label: string;
  labelPlural?: string;
  icon?: string;
  fields: EntityField[];
  capabilities?: {
    create?: boolean;
    edit?: boolean;
    delete?: boolean;
    search?: boolean;
  };
  seed?: Array<Record<string, unknown>>;
}

export interface AppPage {
  id: string;
  name: string;
  path: string;
  layout?: 'default' | 'blank' | 'dashboard' | string;
  blocks: AppBlock[];
}

export interface AppBlock {
  id: string;
  type: string;
  props: Record<string, unknown>;
  visual?: VisualBlockStyle;
  [key: string]: unknown;
}

export interface AppSpec {
  schemaVersion?: string;
  app: {
    name: string;
    tagline?: string;
    description?: string;
    language?: string;
    kind?: string;
    templateId?: string;
  };
  theme: AppTheme;
  navigation?: {
    brand?: string;
    items: Array<{ label: string; pageId: string }>;
  } & Record<string, unknown>;
  entities?: EntitySpec[];
  pages: AppPage[];
  settings?: {
    defaultPageId?: string;
    dataMode?: string;
    showAttribution?: boolean;
  };
  visualOverrides?: Record<string, VisualBlockStyle>;
  [key: string]: unknown;
}

export interface CreatedProjectResponse {
  project: Project;
  userMessage?: Message;
  run?: Run;
  projectId?: ID;
  id?: ID;
}

export interface CreatedMessageResponse {
  message?: Message;
  assistantMessage?: Message;
  run?: Run | null;
  activeRunId?: ID;
  progress?: boolean;
  queued?: boolean;
  queueItemId?: ID;
  queueItem?: QueueItem | null;
  item?: QueueItem | null;
}
