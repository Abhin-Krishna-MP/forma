import { useRef, useState } from 'react';
import { identify } from './detect';
import { accepts, byId, toolAvailable, maxBatchFiles, maxBatchSize, operations, type Format, type Operation, type Settings } from './registry';
import { convertOnServer } from './server-client';
import { convert, type Input, type Output } from './processing';
import type { Workflow } from './preferences';

export type Item = Input & {
  id: string;
  operation: string;
  settings: Settings;
  name: string;
  status: 'ready' | 'processing' | 'done' | 'failed' | 'cancelled';
  message?: string;
  outputs?: Output[];
};
export type Completion = { inputs: Item[]; operation: string; outputs: Output[] };

export const availableOperations = (format: Format) => operations.filter(op => accepts(op, format) && !op.batch && toolAvailable(op));

export function useWorkspace(onComplete: (completion: Completion) => void) {
  const [items, setItems] = useState<Item[]>([]);
  const [operation, setOperation] = useState<Operation>();
  const [workflow, setWorkflow] = useState<Workflow>();
  const [groupSettings, setGroupSettings] = useState<Settings>({});
  const [groupName, setGroupName] = useState('');
  const [running, setRunning] = useState(false);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState('');
  const active = useRef<AbortController | null>(null);
  const uploadActive = useRef(false);

  function choose(tool?: Operation, flow?: Workflow) {
    setOperation(tool);
    setWorkflow(flow);
    setGroupSettings({});
    setGroupName('');
    setNotice('');
    if (tool || flow) setItems(current => current.map(item => {
      const target = tool ?? byId.get(flow!.steps[0].operation);
      return { ...item, operation: target && accepts(target, item.format) ? target.id : '', settings: {}, status: 'ready', outputs: undefined, message: undefined };
    }));
  }

  async function addFiles(files: Iterable<File>, priority: Operation | null | undefined = operation) {
    if (uploadActive.current || active.current) return;
    uploadActive.current = true;
    setAdding(true);
    setNotice('');
    const next: Item[] = [];
    const warnings: string[] = [];
    let size = items.reduce((sum, item) => sum + item.file.size, 0);
    try {
      for (const file of files) {
        if (items.length + next.length >= maxBatchFiles) {
          warnings.push('A session can contain up to 24 files.');
          break;
        }
        if (size + file.size > maxBatchSize) {
          warnings.push(`${file.name} would exceed the 96 MB session limit.`);
          continue;
        }
        try {
          const format = await identify(file);
          const options = availableOperations(format);
          const target = priority ? accepts(priority, format) ? priority.id : '' : options.find(tool => tool.accepts !== 'any')?.id ?? '';
          next.push({ id: crypto.randomUUID(), file, format, operation: target, settings: {}, name: '', status: 'ready' });
          size += file.size;
          if (format === 'file' && !priority) warnings.push(`${file.name} can be archived or checked with SHA-256.`);
        } catch (error) {
          warnings.push(error instanceof Error ? error.message : 'A file could not be read.');
        }
      }
      setItems(current => [...current, ...next]);
      setNotice(warnings.join(' '));
    } finally {
      setAdding(false);
      uploadActive.current = false;
    }
  }

  function update(id: string, patch: Partial<Item>) {
    setItems(current => current.map(item => item.id === id ? { ...item, ...patch } : item));
  }

  function move(id: string, offset: number) {
    setItems(current => {
      const from = current.findIndex(item => item.id === id);
      const to = from + offset;
      if (from < 0 || to < 0 || to >= current.length) return current;
      const next = [...current];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  }

  function clear() {
    if (active.current || uploadActive.current) return;
    setItems([]);
    choose();
  }

  async function run(quality: number, onlyId?: string, consent = false) {
    if (active.current || uploadActive.current) return;
    const first = workflow ? byId.get(workflow.steps[0]?.operation) : operation;
    const group = first?.batch ? first : undefined;
    const candidates = group ? items : items.filter(item => onlyId ? item.id === onlyId : item.status !== 'done');
    if (!candidates.length) return;
    const controller = new AbortController();
    active.current = controller;
    setRunning(true);
    setNotice('');
    const groups = group ? [candidates] : candidates.map(item => [item]);
    try {
      for (const inputs of groups) {
        const item = inputs[0];
        const tool = group ?? byId.get(workflow?.steps[0]?.operation ?? item.operation);
        if (!tool || !toolAvailable(tool) || inputs.some(input => !accepts(tool, input.format))) {
          inputs.forEach(input => update(input.id, { status: 'failed', message: tool ? `Choose files compatible with ${tool.title}.` : 'Choose a supported operation for this file.' }));
          continue;
        }
        if (controller.signal.aborted) {
          inputs.forEach(input => update(input.id, { status: 'cancelled', message: 'Cancelled' }));
          continue;
        }
        inputs.forEach(input => update(input.id, { status: 'processing', outputs: undefined, message: 'Preparing files' }));
        try {
          const steps = workflow?.steps ?? [{ operation: tool.id, settings: group ? groupSettings : item.settings }];
          let currentInputs: Input[] = inputs;
          let outputs: Output[] = [];
          for (const [index, step] of steps.entries()) {
            const selected = byId.get(step.operation);
            if (!selected || !toolAvailable(selected) || currentInputs.some(input => !accepts(selected, input.format))) throw new Error(`Step ${index + 1} has incompatible input.`);
            const finalStep = index === steps.length - 1;
            const settings = selected.settings?.includes('quality') ? { quality: selected.defaults?.quality ?? quality, ...step.settings } : step.settings;
            try {
              if (selected.execution === 'server' && !consent) throw new Error('Confirm the upload before starting this operation.');
              const engine = selected.execution === 'server' ? convertOnServer : convert;
              const parts = selected.batch ? [currentInputs] : currentInputs.map(input=>[input]);
              outputs = [];
              for (const [part, subset] of parts.entries()) {
                const results = await engine({ operation:selected.id,inputs:subset,settings,name: finalStep && parts.length === 1 ? (group ? groupName : item.name) : undefined },controller.signal,label=>{
                  const prefix = parts.length > 1 ? `Part ${part+1}/${parts.length} · ` : '';
                  const message = workflow ? `${index+1}/${steps.length} · ${selected.title} · ${prefix}${label}` : label;
                  inputs.forEach(input=>update(input.id,{message}));
                });
                outputs.push(...results);
                if (outputs.length>128 || outputs.reduce((total,result)=>total+result.blob.size,0)>maxBatchSize) throw new Error('Workflow intermediate results exceed the file or size limit.');
              }
            } catch (error) {
              if (workflow && !controller.signal.aborted) throw new Error(`Step ${index + 1} · ${selected.title}: ${error instanceof Error ? error.message : 'Processing failed.'}`, { cause: error });
              throw error;
            }
            if (!finalStep) currentInputs = await Promise.all(outputs.map(async output=>{
              const file = new File([output.blob],output.name,{type:output.blob.type});
              return {file,format:selected.output==='file'?await identify(file):selected.output};
            }));
          }
          inputs.forEach((input, index) => update(input.id, { status: 'done', message: undefined, outputs: index === 0 ? outputs : undefined }));
          onComplete({ inputs, operation: workflow?.name ?? tool.title, outputs });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Processing failed.';
          inputs.forEach(input => update(input.id, { status: controller.signal.aborted ? 'cancelled' : 'failed', message }));
        }
      }
    } finally {
      active.current = null;
      setRunning(false);
    }
  }

  return {
    items, operation, workflow, groupSettings, groupName, running, adding, notice, setNotice, setGroupSettings, setGroupName,
    choose, addFiles, update, move, clear, run,
    cancel: () => active.current?.abort(),
    remove: (id: string) => setItems(current => current.filter(item => item.id !== id)),
  };
}
export type WorkspaceModel = ReturnType<typeof useWorkspace>;
