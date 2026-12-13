import { Fragment, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Collapse, FormControl, IconButton, InputLabel, Link, MenuItem, Select, Table, TableBody, TableCell, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import ReplayIcon from '@mui/icons-material/Replay';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import DeleteSweepIcon from '@mui/icons-material/DeleteSweep';
import DeleteIcon from '@mui/icons-material/Delete';
import axios from 'axios';
import Blind from './Blind';
import AssetDownloadButton, { S3CopyButton } from './AssetDownloadButton';
import ItemThumbnail from './ItemThumbnail';
import DetailsList from './DetailsList';
import SearchSection from './SearchSection';
import { AppContext } from '../AppContext';
import type { STACItem } from '../types';
import { getProcessingAssets, ProcessingService, type JobResult, type ProcessingJob, type ProcessingSubmission, type ProcessDescription, type ProcessSummary } from '../services/ProcessingService';
import { formatStacDateAsLocalInput } from '../utils/DateUtils';
import { isProcessingItem } from '../utils/ProcessingCollection';
import { isEchoProcess } from '../utils/ProcessingProcess';
import { getAvailableProcessingJobSlots, getProcessingSubmissionCount, MAX_ACTIVE_PROCESSING_JOBS } from '../utils/ProcessingJobCapacity';
import { formatProcessingInputBlocks, getProcessingInputsForCandidate } from '../utils/ProcessingInputs';
import { visuallyHidden } from '../utils/visuallyHidden';

interface ProcessingPanelProps {
  open: boolean;
  onClose: () => void;
  onSubmitted: (submission: ProcessingSubmission, job: ProcessingJob | null, processId: string, itemId: string, inputs: Record<string, unknown>, collection: string, orderKey?: string) => void;
  receipt: { submission: ProcessingSubmission; job: ProcessingJob | null; processId: string; itemId: string } | null;
  jobs: ProcessingJob[] | null;
  jobsLoaded: boolean;
  jobsError: string;
  onRefreshJobs: () => Promise<void>;
  onRefreshJob: (jobID: string) => Promise<void>;
  onRetryJob: (jobID: string) => Promise<boolean>;
  retryableJobIDs: Set<string>;
  jobDetailsByID: Record<string, { collection?: string; itemId?: string; orderKey?: string }>;
  onClearHistory: (jobID?: string) => void;
  candidates: STACItem[];
  onBatchSubmitted: (itemIDs: string[]) => void;
}

const jobStatusLabels = {
  accepted: 'processingAccepted',
  running: 'processingRunning',
  successful: 'processingSuccessful',
  failed: 'processingFailed',
  dismissed: 'processingDismissed',
} as const;

function messageFor(cause: unknown): string {
  if (!axios.isAxiosError(cause)) return cause instanceof Error ? cause.message : String(cause);
  const details = cause.response?.data;
  const body = details && typeof details === 'object' ? details as { message?: string; error?: string; request_id?: string } : null;
  return [cause.response?.status && `HTTP ${cause.response.status}`, body?.message || cause.message,
    body?.error, body?.request_id && `request_id: ${body.request_id}`].filter(Boolean).join(' - ');
}

function formatJobCreatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return formatStacDateAsLocalInput(date).slice(0, 16).replace('T', ' ');
}

export default function ProcessingPanel({ open, onClose, onSubmitted, receipt, jobs, jobsLoaded, jobsError, onRefreshJobs, onRefreshJob, onRetryJob, retryableJobIDs, jobDetailsByID, onClearHistory, candidates, onBatchSubmitted }: ProcessingPanelProps) {
  const { username, stacEndpoint, getValidAuthToken, t } = useContext(AppContext)!;
  const service = useMemo(() => new ProcessingService(import.meta.env.VITE_PROCESSING_URL || '/processing', getValidAuthToken), [getValidAuthToken]);
  const [processes, setProcesses] = useState<ProcessSummary[]>([]);
  const [selected, setSelected] = useState('');
  const [processorMenuWidth, setProcessorMenuWidth] = useState<number>();
  const processorSelectRef = useRef<HTMLDivElement>(null);
  const [description, setDescription] = useState<ProcessDescription | null>(null);
  const [showInputSchema, setShowInputSchema] = useState(false);
  const [showInputBlocks, setShowInputBlocks] = useState(false);
  const [editedInputs, setEditedInputs] = useState<{ contextKey: string; value: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [jobResults, setJobResults] = useState<Record<string, JobResult>>({});
  const [refreshingJobIDs, setRefreshingJobIDs] = useState<Set<string>>(() => new Set());
  const [refreshingAllJobs, setRefreshingAllJobs] = useState(false);
  const [retryingJobID, setRetryingJobID] = useState<string | null>(null);
  const availableJobSlots = jobsLoaded ? getAvailableProcessingJobSlots(jobs, retryingJobID === null ? 0 : 1) : 0;
  const submissionCount = getProcessingSubmissionCount(candidates.length, availableJobSlots);
  const inputCandidates = useMemo(() => candidates.slice(0, submissionCount), [candidates, submissionCount]);
  const inputContextKey = useMemo(() => JSON.stringify([
    selected,
    inputCandidates.map(item => item.id),
    description?.inputs ?? null,
  ]), [selected, inputCandidates, description?.inputs]);
  const defaultInputs = useMemo(
    () => formatProcessingInputBlocks(inputCandidates, description ?? undefined),
    [inputCandidates, description],
  );
  const inputs = editedInputs?.contextKey === inputContextKey ? editedInputs.value : defaultInputs;
  const activeProcessingJobCount = jobs?.filter(job => job.status === 'accepted' || job.status === 'running').length ?? 0;
  const jobSlotCount = t('processingJobSlotCount')
    .replace('{active}', jobsLoaded ? String(activeProcessingJobCount) : '—')
    .replace('{max}', String(MAX_ACTIVE_PROCESSING_JOBS));
  const processingJobsMaxedOut = jobsLoaded && activeProcessingJobCount >= MAX_ACTIVE_PROCESSING_JOBS;
  const slotIndicatorColor = !jobsLoaded ? 'text.secondary'
    : processingJobsMaxedOut ? 'error.main' : 'success.main';
  const loadingResults = useRef(new Set<string>());
  const [expandedJob, setExpandedJob] = useState<string | null>(null);
  const [rawDetailsJob, setRawDetailsJob] = useState<string | null>(null);
  const visibleJobs = jobs?.slice().sort((first, second) => {
    const createdAt = (job: ProcessingJob) => {
      if (receipt?.job?.jobID === job.jobID && !job.created) return Infinity;
      const timestamp = Date.parse(job.created ?? '');
      return Number.isNaN(timestamp) ? -Infinity : timestamp;
    };
    return createdAt(second) - createdAt(first);
  }) ?? null;

  useEffect(() => {
    if (!open || !username) return;
    let active = true;
    service.getProcesses()
      .then(available => {
        if (active) {
          setProcesses(available.filter(process => !isEchoProcess(process)));
          setError('');
        }
      })
      .catch(cause => { if (active) setError(messageFor(cause)); });
    return () => { active = false; };
  }, [open, username, service]);

  useEffect(() => {
    if (!open || !selected) return;
    let active = true;
    service.getProcess(selected)
      .then(details => { if (active) {
        setDescription(details);
      } })
      .catch(cause => { if (active) setError(messageFor(cause)); });
    return () => { active = false; };
  }, [open, selected, service, candidates]);

  useEffect(() => {
    if (!open || !jobs) return;
    jobs.filter(job => job.status === 'successful' && jobResults[job.jobID] === undefined && !loadingResults.current.has(job.jobID))
      .forEach(job => {
        loadingResults.current.add(job.jobID);
        service.getResults(job.jobID)
          .then(results => setJobResults(current => ({ ...current, [job.jobID]: results })))
          .catch(cause => setError(messageFor(cause)))
          .finally(() => { loadingResults.current.delete(job.jobID); });
      });
  }, [open, jobs, jobResults, service]);

  const inspectJob = async (job: ProcessingJob) => {
    if (expandedJob === job.jobID) { setExpandedJob(null); return; }
    setExpandedJob(job.jobID);
    if (job.status !== 'successful' && job.status !== 'failed' && job.status !== 'dismissed') return;
    try {
      const results = await service.getResults(job.jobID);
      setJobResults(current => ({ ...current, [job.jobID]: results }));
    } catch (cause) { setError(messageFor(cause)); }
  };

  const getJobDetails = (job: ProcessingJob): [string, string][] => {
    const item = jobDetailsByID[job.jobID];
    const jobReceipt = receipt?.job?.jobID === job.jobID ? receipt : null;
    const result = jobResults[job.jobID];
    const rows: [string, string | number | null | undefined][] = [
      [t('processingJobId'), job.jobID],
      [t('processingProcessor'), job.processID || jobReceipt?.processId],
      [t('currentStatus'), t(jobStatusLabels[job.status])],
      [t('collection'), item?.collection],
      [t('itemId'), item?.itemId || jobReceipt?.itemId],
      [t('orderKey'), item?.orderKey],
      [t('dateRequested'), job.created && formatJobCreatedAt(job.created)],
      [t('lastUpdated'), job.updated && formatJobCreatedAt(job.updated)],
      [t('processingProgress'), job.progress == null ? undefined : `${job.progress}%`],
      [t('statusMessage'), job.message],
      [t('processingResultStatus'), result && 'results' in result ? result.status : undefined],
      [t('processingResultMessage'), result && 'results' in result ? result.message : undefined],
      [t('processingResultError'), result && 'results' in result ? result.error : undefined],
      [t('processingSubmissionStatus'), jobReceipt ? `HTTP ${jobReceipt.submission.status}` : undefined],
      [t('processingSubmissionLocation'), jobReceipt?.submission.location],
    ];
    return rows.filter((row): row is [string, string | number] => row[1] !== undefined && row[1] !== null && row[1] !== '')
      .map(([label, value]) => [label, String(value)]);
  };

  const refreshJob = async (jobID: string) => {
    setRefreshingJobIDs(previous => new Set(previous).add(jobID));
    try { await onRefreshJob(jobID); }
    finally {
      setRefreshingJobIDs(previous => {
        const updated = new Set(previous);
        updated.delete(jobID);
        return updated;
      });
    }
  };

  const refreshAllJobs = async () => {
    setRefreshingAllJobs(true);
    try {
      await onRefreshJobs();
      const activeJobIDs = visibleJobs?.filter(job => job.status === 'accepted' || job.status === 'running')
        .map(job => job.jobID) ?? [];
      for (const jobID of activeJobIDs) await refreshJob(jobID);
    } finally { setRefreshingAllJobs(false); }
  };

  const retryJob = async (jobID: string) => {
    if (!jobsLoaded) { setError(t('processingJobsLoading')); return; }
    if (availableJobSlots === 0 || busy || retryingJobID !== null) { setError(t('processingJobCapacityReached')); return; }
    setRetryingJobID(jobID);
    setError('');
    try {
      if (!await onRetryJob(jobID)) setError(t('processingRetryUnavailable'));
    } catch (cause) { setError(messageFor(cause)); }
    finally { setRetryingJobID(null); }
  };

  const execute = async () => {
    let inputBlocks: Record<string, unknown>[];
    try {
      const parsedBlocks: unknown[] = inputs.split(/^[ \t]*\.\.\.[ \t]*$/m).map(block => JSON.parse(block));
      if (parsedBlocks.length !== inputCandidates.length || parsedBlocks.some(value => value === null || typeof value !== 'object' || Array.isArray(value))) {
        throw new Error('Invalid candidate input blocks');
      }
      inputBlocks = parsedBlocks as Record<string, unknown>[];
    } catch {
      setError(t('processingInvalidInputs'));
      return;
    }
    if (!selected || !description || inputCandidates.length === 0 || candidates.some(item => !isProcessingItem(item)) || retryingJobID !== null) {
      setError(t('processingInvalidInputs'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const results = await Promise.all(inputCandidates.map(async (item, index) => {
        const itemInputs = getProcessingInputsForCandidate(description, item, inputBlocks[index]);
        try {
          return { status: 'submitted' as const, item, itemInputs, response: await service.execute(selected, itemInputs) };
        } catch (cause) {
          return { status: 'failed' as const, item, error: `${item.id}: ${messageFor(cause)}` };
        }
      }));
      const failedItems: string[] = [];
      const submittedItemIDs: string[] = [];
      for (const result of results) {
        if (result.status === 'failed') {
          failedItems.push(result.error);
          continue;
        }
        const { item, itemInputs, response } = result;
        const job = response.result && 'jobID' in response.result ? response.result : null;
        const locationJobId = response.location?.match(/\/jobs\/([^/?#]+)/)?.[1];
        onSubmitted(response, job ?? (locationJobId ? {
          type: 'process', jobID: decodeURIComponent(locationJobId), status: 'accepted', processID: selected,
        } : null), selected, item.id, itemInputs, item.collection,
        item.properties.order_key == null ? undefined : String(item.properties.order_key));
        submittedItemIDs.push(item.id);
      }
      if (failedItems.length) setError(failedItems.join(' | '));
      if (submittedItemIDs.length) onBatchSubmitted(submittedItemIDs);
    }
    finally { setBusy(false); }
  };

  return (
    <Blind open={open} onClose={onClose} align="right" width={580}>
      <Box sx={{ px: { xs: 1, sm: 2 }, pb: 2, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 1.5 }} data-tour="processing">
        <Typography variant="h6" color="primary">{t('processingTitle')}</Typography>
        {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
        {!jobsLoaded && !jobsError && <Alert severity="info">{t('processingJobsLoading')}</Alert>}
        {jobsLoaded && candidates.length > 0 && availableJobSlots === 0 && <Alert severity="info">{t('processingJobCapacityReached')}</Alert>}
        <SearchSection title={t('processingProcessor')} summary={processes.find(process => process.id === selected)?.title || selected || t('processingProcess')} defaultOpen>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 1 }}>
        <FormControl ref={processorSelectRef} fullWidth variant="outlined" size="small">
          <InputLabel shrink id="processing-processor-label">{t('processingProcessor')}</InputLabel>
          <Select labelId="processing-processor-label" label={t('processingProcessor')} size="small" displayEmpty value={selected}
            MenuProps={{ slotProps: { paper: { sx: { width: processorMenuWidth, maxWidth: processorMenuWidth } } } }}
            renderValue={value => {
              if (!value) return t('processingProcess');
              const process = processes.find(candidate => candidate.id === value);
              return process?.title || String(value);
            }}
            onOpen={() => {
              const width = processorSelectRef.current?.getBoundingClientRect().width;
              if (width) setProcessorMenuWidth(width);
            }}
            onChange={event => {
              setSelected(event.target.value); setDescription(null); setShowInputSchema(false); setShowInputBlocks(false); setError('');
            }}>
            <MenuItem value="" disabled>{t('processingProcess')}</MenuItem>
            {processes.map(process => <MenuItem key={process.id} value={process.id} sx={{ alignItems: 'flex-start', whiteSpace: 'normal', py: 1 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2">{process.title || process.id}</Typography>
                {process.description && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                  {process.description}
                </Typography>}
              </Box>
            </MenuItem>)}
          </Select>
        </FormControl>
        {description && <>
          <Link component="button" type="button" variant="body2" sx={{ display: 'inline-flex', alignItems: 'center', justifySelf: 'end', minHeight: 28 }}
            aria-expanded={showInputSchema} aria-controls={showInputSchema ? 'processing-description-json' : undefined}
            onClick={() => setShowInputSchema(open => !open)}>
            {t('processingDescription')}
            <ExpandMoreIcon sx={{ fontSize: 16, transition: 'transform 150ms', transform: showInputSchema ? 'rotate(180deg)' : 'none' }} />
          </Link>
          <Collapse in={showInputSchema} unmountOnExit>
            <Box id="processing-description-json" sx={{ minWidth: 0, p: 1, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'action.hover' }}>
            <Box component="pre" sx={{ m: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: '"Cascadia Code", monospace', fontSize: 12 }}>
                {JSON.stringify(description.inputs, null, 2)}
              </Box>
            </Box>
          </Collapse>
        </>}
        </Box>
        </SearchSection>
        <SearchSection title={t('processingInputsHeading')} defaultOpen>
          {(candidates.length > 0 || description) && <Alert severity="info" sx={{
            px: 1, py: 0.5, fontSize: '0.7rem', lineHeight: 1.35,
            '& .MuiAlert-message': { minWidth: 0, py: 0 },
            '& .MuiAlert-icon': { fontSize: 18, mr: 0.75, py: 0 },
          }}>
            {t('processingLimitedCollections')}
          </Alert>}
          {inputCandidates.length > 0 && <Box component="ul" sx={{ listStyle: 'none', m: 0, mt: 1, p: 0, display: 'grid', gap: 1 }}>
            {inputCandidates.map(item => {
              const orderKey = item.properties.order_key;
              const hasOrderKey = orderKey !== null && orderKey !== undefined && String(orderKey) !== '';
              return <Box component="li" key={item.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                <ItemThumbnail key={JSON.stringify([username, stacEndpoint, item.collection, item.id])}
                  collection={item.collection} itemId={item.id} open={open} />
                <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <Typography variant="body2" color="text.secondary">
                    <Box component="span" sx={visuallyHidden}>{t('collection')}: </Box>{item.collection}
                  </Typography>
                  <Typography variant="body2">
                    <Box component="span" sx={visuallyHidden}>{t(hasOrderKey ? 'orderKey' : 'itemId')}: </Box>
                    {hasOrderKey ? String(orderKey) : item.id}
                  </Typography>
                </Box>
              </Box>;
            })}
          </Box>}
          {inputCandidates.length > 0 && <>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 0.5 }}>
            <Link component="button" type="button" variant="body2" sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 28 }}
              aria-expanded={showInputBlocks} aria-controls={showInputBlocks ? 'processing-input-json' : undefined}
              onClick={() => setShowInputBlocks(open => !open)}>
              {t('processingInput')}
              <ExpandMoreIcon sx={{ fontSize: 16, transition: 'transform 150ms', transform: showInputBlocks ? 'rotate(180deg)' : 'none' }} />
            </Link>
            </Box>
            <Collapse in={showInputBlocks} unmountOnExit>
              <TextField id="processing-input-json" multiline minRows={3} maxRows={10} size="small" fullWidth
                helperText={t('processingInputHelp')} value={inputs}
                slotProps={{
                  input: { sx: { fontFamily: '"Cascadia Code", monospace', fontSize: 12 } },
                  htmlInput: { 'aria-label': t('processingInput') },
                }}
                onChange={event => setEditedInputs({ contextKey: inputContextKey, value: event.target.value })} />
            </Collapse>
          </>}
        </SearchSection>
        {description && <>
          <Button variant="contained" color={processingJobsMaxedOut ? 'error' : 'primary'}
            sx={processingJobsMaxedOut ? {
              '&.Mui-disabled': {
                backgroundColor: 'error.light',
                color: 'error.dark',
              },
            } : undefined}
            disabled={busy || retryingJobID !== null || !jobsLoaded || !description || candidates.length === 0 || candidates.some(item => !isProcessingItem(item)) || submissionCount === 0}
            onClick={execute}>
            {processingJobsMaxedOut
              ? t('processingExecuteMaxedOut')
                .replace('{active}', String(activeProcessingJobCount))
                .replace('{max}', String(MAX_ACTIVE_PROCESSING_JOBS))
              : t('processingExecute').replace('{count}', String(submissionCount))}
          </Button>
        </>}
        {busy && <CircularProgress size={20} />}
        {jobsError && <Alert severity="error">{jobsError}</Alert>}
        <SearchSection title={t('processingJobsHeading')} summary={jobSlotCount} defaultOpen>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: slotIndicatorColor }}>
              <Box aria-hidden="true" sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'currentColor' }} />
              <Typography variant="caption" sx={{ color: 'inherit', fontWeight: 600 }}>
                {jobSlotCount}
              </Typography>
            </Box>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Tooltip title={t('clearCompletedHistory')}>
              <span><IconButton size="small" aria-label={t('clearCompletedHistory')}
                disabled={!jobs?.some(job => job.status !== 'accepted' && job.status !== 'running')}
                color={jobs?.some(job => job.status !== 'accepted' && job.status !== 'running') ? 'error' : 'default'}
                onClick={() => onClearHistory()}><DeleteSweepIcon fontSize="small" /></IconButton></span>
            </Tooltip>
            <Tooltip title={t('processingRefresh')}>
              <IconButton size="small" aria-label={t('processingRefresh')} disabled={refreshingAllJobs || refreshingJobIDs.size > 0}
                onClick={() => void refreshAllJobs()}>
                {refreshingAllJobs ? <CircularProgress size={20} /> : <RefreshIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
        {visibleJobs === null && !jobsError && <CircularProgress size={20} />}
        {visibleJobs?.length === 0 && <Typography variant="body2" color="text.secondary">{t('processingNoJobs')}</Typography>}
        {visibleJobs && visibleJobs.length > 0 && <Table size="small"><TableBody>
          {visibleJobs.map(job => {
            const httpAssets = getProcessingAssets(jobResults[job.jobID]);
            const s3Assets = getProcessingAssets(jobResults[job.jobID], 's3');
            const itemDetails = jobDetailsByID[job.jobID];
            const hasRetryInputs = retryableJobIDs.has(job.jobID);
            const canRetry = hasRetryInputs && jobsLoaded && availableJobSlots > 0 && !busy && retryingJobID === null;
            const retryTooltip = !hasRetryInputs ? 'processingRetryInputsUnavailable'
              : !jobsLoaded ? 'processingJobsLoading'
                : canRetry ? 'retryProcessingJob' : 'processingJobCapacityReached';
            return <Fragment key={job.jobID}>
            <TableRow hover sx={{ '& > td': { borderBottom: expandedJob === job.jobID ? 0 : undefined } }}>
            <TableCell sx={{ overflowWrap: 'anywhere', px: { xs: 0, sm: 2 } }}>
              <Box sx={{ display: 'flex', gap: 1, minWidth: 0 }}>
              <ItemThumbnail key={JSON.stringify([username, stacEndpoint, itemDetails?.collection, itemDetails?.itemId])}
                collection={itemDetails?.collection} itemId={itemDetails?.itemId} open={open} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2">{job.processID || t('processingJobs')}</Typography>
              {itemDetails?.collection && <Typography variant="body2" color="text.secondary">
                <Box component="span" sx={visuallyHidden}>{t('collection')}: </Box>{itemDetails.collection}
              </Typography>}
              {itemDetails?.orderKey && <Typography variant="body2" color="text.secondary" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={itemDetails.orderKey}>
                <Box component="span" sx={visuallyHidden}>{t('orderKey')}: </Box>{itemDetails.orderKey}
              </Typography>}
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0, gap: 0.5, whiteSpace: 'nowrap' }}>
                {(job.status === 'accepted' || job.status === 'running') && <Tooltip title={t('processingRefresh')}>
                  <span><IconButton size="small" aria-label={t('processingRefresh')} disabled={refreshingAllJobs || refreshingJobIDs.has(job.jobID)}
                    onClick={() => void refreshJob(job.jobID)}>
                    {refreshingJobIDs.has(job.jobID) ? <CircularProgress size={20} /> : <RefreshIcon fontSize="small" />}
                  </IconButton></span>
                </Tooltip>}
                {job.status === 'failed' && <Tooltip title={t(retryTooltip)}>
                  <span><IconButton size="small" color="error" aria-label={`${t(retryTooltip)} - ${job.jobID}`}
                    disabled={!canRetry} onClick={() => void retryJob(job.jobID)}>
                    {retryingJobID === job.jobID ? <CircularProgress size={20} /> : <ReplayIcon fontSize="small" />}
                  </IconButton></span>
                </Tooltip>}
                {job.status !== 'accepted' && job.status !== 'running' && <Tooltip title={t('removeFromHistory')}>
                  <IconButton size="small" color="error" aria-label={`${t('removeFromHistory')} - ${job.jobID}`}
                    onClick={() => onClearHistory(job.jobID)}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>}
              </Box>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mt: 0.5 }}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
                {job.status === 'successful' && s3Assets.length > 0 ? <S3CopyButton assets={s3Assets} /> :
                  <Tooltip title={job.status === 'failed' ? job.message || t('errorUnknownProcessingFailure') : ''}>
                    <Typography variant="caption" sx={{ fontWeight: 'bold', px: { xs: 0.5, sm: 1 }, py: 0.5, borderRadius: '4px', whiteSpace: 'nowrap',
                      bgcolor: job.status === 'successful' ? '#e8f5e9' : job.status === 'failed' ? '#ffebee' : job.status === 'running' ? '#fff3e0' : theme => theme.palette.mode === 'dark' ? theme.palette.action.selected : '#f5f5f5',
                      color: job.status === 'successful' ? 'success.main' : job.status === 'failed' ? 'error.main' : job.status === 'running' ? 'warning.main' : 'text.primary',
                    }}>
                      {t(jobStatusLabels[job.status])}
                      {job.progress != null && job.status === 'running' ? ` (${job.progress}%)` : ''}
                    </Typography>
                  </Tooltip>}
                {job.status === 'successful' && httpAssets.length > 0 && <AssetDownloadButton assets={httpAssets} compact />}
              </Box>
              <Link component="button" variant="caption" aria-expanded={expandedJob === job.jobID}
                aria-controls={expandedJob === job.jobID ? `processing-details-${job.jobID}` : undefined}
                aria-label={`${t(expandedJob === job.jobID ? 'hideDetails' : 'showDetails')} - ${job.jobID}`}
                sx={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, minHeight: 28 }} onClick={() => void inspectJob(job)}>
                {expandedJob === job.jobID ? t('hideDetails') : t('showDetails')}
                <ExpandMoreIcon sx={{ fontSize: 16, transition: 'transform 150ms', transform: expandedJob === job.jobID ? 'rotate(180deg)' : 'none' }} />
              </Link>
              </Box>
              </Box>
              </Box>
            </TableCell>
            </TableRow>
            <TableRow>
              <TableCell sx={{ py: 0, px: 1, ...(expandedJob !== job.jobID && { borderBottom: 0 }) }}>
                <Collapse in={expandedJob === job.jobID} unmountOnExit>
                  <Box id={`processing-details-${job.jobID}`}>
                    <DetailsList id={`processing-details-fields-${job.jobID}`} rows={getJobDetails(job)} />
                    <Link component="button" variant="caption" aria-expanded={rawDetailsJob === job.jobID}
                      onClick={() => setRawDetailsJob(current => current === job.jobID ? null : job.jobID)}
                      sx={{ mb: 1.5 }}>
                      {t(rawDetailsJob === job.jobID ? 'processingHideRawDetails' : 'processingShowRawDetails')}
                    </Link>
                    {rawDetailsJob === job.jobID && <Box component="pre" sx={{ m: 0, pb: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 12 }}>
                      {JSON.stringify({
                        job,
                        result: jobResults[job.jobID],
                        submission: receipt?.job?.jobID === job.jobID ? receipt.submission : undefined,
                      }, null, 2)}
                    </Box>}
                  </Box>
                </Collapse>
              </TableCell>
            </TableRow>
            </Fragment>;
          })}
        </TableBody></Table>}
        </SearchSection>
      </Box>
    </Blind>
  );
}