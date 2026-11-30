import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createUkladTestHarness } from '@ukladjs/core/testing';
import { memoryStorageAdapter, persist } from '@ukladjs/persist';
import { afterEach, expect, it, vi } from 'vitest';
import { appIds } from '@/app/uklad/catalog';
import { createAppRuntime } from '@/app/uklad/runtime';
import { UkladProvider } from '@/app/uklad/bindings';
import { registerHeadlessApplication } from '@/platform/headless/register';
import { PERSIST_KEYS } from '@/platform/web/persistence';
import type { DataVersion } from '@/features/app-shell/data-version';
import { ConfirmationDialog } from '@/features/app-shell/ui/ConfirmationDialog';
import VersionSelector from '@/features/app-shell/ui/VersionSelector';
import { SaveImportError } from '../import-error';
import { analyzeSave } from '../decoder/analyze';
import { saveGameData, extractionContext, snapshotFixture, storageFixture, transportFixture, saveFixture, saveEntity, heliumItemAsset } from '../decoder/test-fixture';
import { MySavesPage } from './MySavesPage';

// Map rendering has its own suite; this suite exercises the save view navigation.
vi.mock('./SaveMap', () => ({ SaveMap: () => <div /> }));

const owners: { runtime: ReturnType<typeof createAppRuntime>; persistence: ReturnType<typeof persist> }[] = [];
afterEach(async () => {
    cleanup();
    for (const owner of owners.splice(0)) { await owner.persistence.dispose(); owner.runtime.dispose(); }
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
    vi.unstubAllGlobals();
});

async function setup(error?: SaveImportError, save: unknown = snapshotFixture()) {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    const runtime = createAppRuntime();
    registerHeadlessApplication(runtime, { effects: { decodeSaveFile: async () => {
        if (error) throw error;
        return analyzeSave(await save, extractionContext);
    } } });
    const persistence = persist(runtime, { storage: memoryStorageAdapter(), keys: PERSIST_KEYS, prefix: 'saves-ui-test' });
    persistence.hydrate();
    runtime.dispatch([appIds.events.APP_SET_DATA_VERSION, 'update2_QoL', structuredClone(saveGameData)]);
    owners.push({ runtime, persistence });
    render(<UkladProvider runtime={runtime}><VersionSelector /><MySavesPage /><ConfirmationDialog /></UkladProvider>);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Try a demo factory' })).toBeEnabled());
    return { runtime, persistence };
}

async function interact(action: () => void) {
    await act(async () => {
        action();
        for (const { runtime } of owners) await createUkladTestHarness(runtime).flush();
    });
}

async function importSave(name: string) {
    fireEvent.change(screen.getByLabelText('Choose save file'), { target: { files: [saveFile(name)] } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Update' })).toBeVisible());
}

function saveFile(name = 'world') {
    const file = new File(['save data'], `${name}.sav`);
    Object.defineProperty(file, 'arrayBuffer', { value: async () => new ArrayBuffer(9) });
    return file;
}

function selectDataVersion(version: DataVersion) {
    fireEvent.change(screen.getByRole('combobox', { name: 'Game data version' }), { target: { value: version } });
}

it('warns about changed mappings until the user updates the save', async () => {
    const { runtime } = await setup();
    await importSave('Workshop');
    const warning = 'Save mappings have changed. Select Update and choose your .sav file again.';
    expect(screen.queryByRole('button', { name: warning })).toBeNull();

    const harness = createUkladTestHarness(runtime);
    const state = harness.getState();
    const workspace = structuredClone(state.savesWorkspaces[state.savesActiveWorkspaceId!]);
    workspace.snapshot.gameData.revision = `sha256:${'a'.repeat(64)}`;
    await interact(() => harness.restoreState({ ...state, savesWorkspaces: { ...state.savesWorkspaces, [workspace.id]: workspace } }));
    expect(screen.getByRole('button', { name: warning })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog', { name: 'Update save' });
    fireEvent.change(within(dialog).getByLabelText('Choose save file'), { target: { files: [saveFile('Workshop')] } });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: warning })).toBeNull();
});

it('replaces the save picker with version guidance until the latest data is selected', async () => {
    await setup();
    selectDataVersion('update1');
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('To import a save, select the latest game data version (Update 2 QoL) from the dropdown at the top of the app.');
    expect(screen.queryByRole('region', { name: 'Save import' })).toBeNull();
    expect(screen.queryByLabelText('Choose save file')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Where to find .sav files' })).toBeNull();

    selectDataVersion('update2_QoL');
    expect(await screen.findByRole('button', { name: 'Choose save file' })).toBeEnabled();
    expect(notice).not.toBeInTheDocument();
    await importSave('Workshop');
});

it.each(['Import your save', 'Update'])('hides the workspace action “%s” on versions without save mappings', async action => {
    await setup();
    if (action === 'Update') await importSave('Workshop');
    else await interact(() => { fireEvent.click(screen.getByRole('button', { name: 'Try a demo factory' })); });
    expect(screen.getByRole('button', { name: action })).toBeEnabled();

    selectDataVersion('playtest');
    expect(await screen.findByRole('status')).toHaveTextContent('Update 2 QoL');
    expect(screen.queryByRole('button', { name: action })).toBeNull();
    expect(screen.getByRole('tabpanel', { name: 'Map' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled();

    selectDataVersion('update2_QoL');
    expect(await screen.findByRole('button', { name: action })).toBeEnabled();
});

it('finds items beyond the locker preview and clears back to the habitat cards', async () => {
    await setup();
    await interact(() => { fireEvent.click(screen.getByRole('button', { name: 'Try a demo factory' })); });
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Personal storage' })); });
    const search = screen.getByRole('searchbox', { name: 'Find item' });
    expect(screen.queryByText('Star Tears')).toBeNull();
    fireEvent.change(search, { target: { value: ' tEaRs ' } });
    const result = within(await screen.findByRole('article', { name: 'Personal Storage #611524' }));
    expect(result.getByRole('row', { name: 'Star Tears 5' })).toBeVisible();
    expect(result.getAllByRole('rowheader')).toHaveLength(1);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Habitat #417717' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Habitat #611473' })).toBeVisible();
    fireEvent.change(search, { target: { value: 'gem' } });
    const gems = within(await screen.findByRole('article', { name: 'Personal Storage #611526' }));
    expect(gems.getAllByRole('rowheader').length).toBeGreaterThan(5);
    expect(gems.queryByRole('button')).toBeNull();
    fireEvent.change(search, { target: { value: 'missing item' } });
    expect(await screen.findByText('No matching items.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(search).toHaveFocus();
    expect(search).toHaveValue('');
    expect(screen.getByRole('heading', { name: 'Habitat #417717' })).toBeVisible();
    expect(screen.queryByText('Star Tears')).toBeNull();
});

it('lets a first visitor explore the demo and replace it with their own save', async () => {
    const { runtime } = await setup();
    const harness = createUkladTestHarness(runtime);
    expect(screen.getByRole('heading', { level: 1, name: 'StarRupture Interactive Map' })).toBeVisible();
    await interact(() => { fireEvent.click(screen.getByRole('button', { name: 'Try a demo factory' })); });
    expect(screen.getByRole('tab', { name: 'Map' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Sample data. Import your save to explore your own factory.')).toBeVisible();
    const demo = harness.getSubscriptionValue([appIds.subscriptions.SAVES_ACTIVE_WORKSPACE])!;
    expect(demo.isDemo).toBe(true);
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Personal storage' })); });
    expect(screen.getByRole('heading', { name: 'Habitat #417717' })).toBeVisible();
    const locker = within(screen.getByRole('article', { name: 'Personal Storage #417779' }));
    expect(locker.getByRole('row', { name: /Basic Building Material.*18,000/ })).toBeVisible();
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Storage' })); });
    expect(screen.getByText('All storage was full when the game was saved.')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Storage' })).toBeNull();
    expect(screen.queryByText('Storage full')).toBeNull();
    const foundry = within(screen.getByRole('article', { name: 'Wolfram Foundry' }));
    const material = within(foundry.getByRole('row', { name: /^Basic Building Material/ }));
    expect(material.queryByText('Full')).toBeNull();
    expect(foundry.getByRole('columnheader', { name: 'Buildings with room' })).toBeVisible();
    expect(material.getByRole('cell', { name: '0/3' })).toBeVisible();
    expect(material.getByRole('cell', { name: '12,000 / 12,000' })).toBeVisible();
    await interact(() => {
        runtime.dispatch([appIds.events.SAVES_SET_MAP_VIEWPORT, demo.id, 100, 100, 1]);
        runtime.dispatch([appIds.events.SAVES_SELECT_MAP_NODE, demo.id, 870818]);
        fireEvent.click(screen.getByRole('button', { name: 'Import your save' }));
    });
    expect(screen.getByRole('dialog', { name: 'Import save' })).toBeVisible();
    await importSave('My factory');
    const workspace = harness.getSubscriptionValue([appIds.subscriptions.SAVES_ACTIVE_WORKSPACE])!;
    expect(workspace.name).toBe('My factory');
    expect(workspace.isDemo).toBeUndefined();
    expect(harness.getState().savesMapViewports[workspace.id]).toBeUndefined();
    expect(harness.getState().savesMapSelectedNodes[workspace.id]).toBeUndefined();
    expect(screen.queryByText('Sample data. Import your save to explore your own factory.')).toBeNull();
    expect(screen.queryByRole('heading', { level: 1, name: 'StarRupture Interactive Map' })).toBeNull();
    await interact(() => { runtime.dispatch([appIds.events.SAVES_OPEN_DEMO, 'Demo factory']); });
    expect(harness.getSubscriptionValue([appIds.subscriptions.SAVES_ACTIVE_WORKSPACE])).toEqual(workspace);
});

it('opens the demo refinery as a separate multi-target plan with its shared calcium supply and configured recipes', async () => {
    const { runtime } = await setup();
    const harness = createUkladTestHarness(runtime);
    await interact(() => {
        runtime.dispatch([appIds.events.PLANNER_CREATE_TAB, 'existing', 'My plan', 'single']);
        fireEvent.click(screen.getByRole('button', { name: 'Try a demo factory' }));
    });
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Factory plans' })); });
    const refinery = within(screen.getByRole('article', { name: 'Power network 616' }));
    expect(screen.queryByRole('heading', { name: 'Factory plans' })).toBeNull();
    expect(refinery.getByRole('columnheader', { name: 'Installed capacity /min' })).toBeVisible();
    expect(refinery.getByRole('columnheader', { name: 'Target rate /min' })).toBeVisible();
    expect(refinery.getByRole('row', { name: 'Calcite Sheets 240 288' })).toBeVisible();
    const compare = refinery.getByRole('button', { name: 'Compare buildings' });
    expect(compare).toHaveAttribute('aria-expanded', 'false');
    expect(refinery.queryByRole('table', { name: 'Buildings' })).toBeNull();
    await interact(() => { fireEvent.click(compare); });
    expect(compare).toHaveAttribute('aria-expanded', 'true');
    const table = within(refinery.getByRole('table', { name: 'Buildings' }));
    expect(table.getAllByRole('columnheader').map(cell => cell.textContent)).toEqual(['Building', 'Plan needs', 'On this network', 'To build']);
    expect(table.getByRole('row', { name: 'Fabricator 5 4 1' })).toBeVisible();
    await interact(() => { fireEvent.click(compare); });
    expect(refinery.queryByRole('table', { name: 'Buildings' })).toBeNull();
    expect(harness.getSubscriptionValue([appIds.subscriptions.PLANNER_COMPARISON_CORE_IDS])).toEqual([]);
    await interact(() => { fireEvent.click(refinery.getByRole('button', { name: 'Open in Planner' })); });
    expect(harness.getState().uiActiveTab).toBe('planner');
    expect(harness.getState().plannerTabs.map(tab => tab.name)).toEqual(['My plan', 'Power network 616']);
    expect(harness.getSubscriptionValue([appIds.subscriptions.PLANNER_ACTIVE_TAB])).toMatchObject({
        mode: 'multi', multiTargets: [{ itemId: 'calcite_sheets', amount: 288 }, { itemId: 'powder_calcium', amount: 288 }],
        recipeSelections: { block_calcium: 'smelter:2', calcite_sheets: 'fabricator:4', powder_calcium: 'furnace:1' },
        resources: [{ itemId: 'ore_calcium', ratePerMinute: 240, enabled: true, coreName: 'Calcium Refinery' }],
    });
    const flow = harness.getSubscriptionValue([appIds.subscriptions.PLANNER_PRODUCTION_FLOW]);
    expect(flow.nodes.find(node => node.outputItem === 'ore_calcium')).toMatchObject({ nodeType: 'input', buildingCount: 1 });
    expect(flow.nodes.find(node => node.outputItem === 'block_calcium')).toMatchObject({ buildingCount: 4 });
});

it('explains a recipe fallback and opens Planner with the recipe and rate shown on the card', async () => {
    const save = snapshotFixture();
    for (const id of [101, 200, 201]) {
        Object.assign(save.itemData.Mass.electricitySubsystemState.nodeData, {
            [`(UId=(ID=${id}))`]: { handle: { iD: id }, subGraph: { subGraphId: 42 } },
        });
    }
    const { runtime } = await setup(undefined, save);
    await importSave('Workshop');
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Factory plans' })); });
    const card = within(screen.getByRole('article', { name: 'Power network 42' }));
    expect(card.getByText('The preferred recipes need Goethite Ore. This plan uses other configured recipes for Tube.')).toBeVisible();
    expect(card.getByRole('row', { name: 'Tube 600 320' })).toBeVisible();
    await interact(() => { fireEvent.click(card.getByRole('button', { name: 'Open in Planner' })); });
    const harness = createUkladTestHarness(runtime);
    expect(harness.getSubscriptionValue([appIds.subscriptions.PLANNER_ACTIVE_TAB])).toMatchObject({
        multiTargets: [{ itemId: 'tube', amount: 320 }], recipeSelections: { tube: 'fabricator:9' },
    });
});

it('opens a fitted plan only when the network covers its required input', async () => {
    const save = snapshotFixture();
    const { runtime } = await setup(undefined, save);
    await importSave('Workshop');
    const openPlans = () => interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Factory plans' })); });
    const network = () => within(screen.getByRole('article', { name: 'Power network 9' }));
    await openPlans();
    expect(network().getByText('Missing supply for Titanium Ore.')).toBeVisible();
    expect(network().getByRole('button', { name: 'Open in Planner' })).toBeDisabled();
    expect(network().queryByRole('button', { name: 'Compare buildings' })).toBeNull();

    // The same Cores also cover a smelter and a Fabricator v.2 on another network.
    save.itemData.Mass.entities['(ID=210)'] = save.itemData.Mass.entities['(ID=10)'];
    Object.assign(save.itemData.Mass.electricitySubsystemState.nodeData, {
        '(UId=(ID=101))': { handle: { iD: 101 }, subGraph: { subGraphId: 9 } },
        '(UId=(ID=210))': { handle: { iD: 210 }, subGraph: { subGraphId: 8 } },
        '(UId=(ID=201))': { handle: { iD: 201 }, subGraph: { subGraphId: 8 } },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog', { name: 'Update save' });
    fireEvent.change(within(dialog).getByLabelText('Choose save file'), { target: { files: [saveFile('Workshop')] } });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await openPlans();
    expect(network().getByRole('row', { name: 'Titanium Bar 60 120' })).toBeVisible();
    await interact(() => { fireEvent.click(network().getByRole('button', { name: 'Compare buildings' })); });
    // Only the one smelter on network 9 counts, even though both Cores cover it.
    expect(network().getByRole('row', { name: 'Smelter 2 1 1' })).toBeVisible();
    expect(network().getByRole('row', { name: 'Fabricator 0 1 0' })).toBeVisible();
    expect(network().queryByRole('row', { name: /^Fabricator v\.2 / })).toBeNull();
    await interact(() => { fireEvent.click(network().getByRole('button', { name: 'Open in Planner' })); });
    expect(createUkladTestHarness(runtime).getSubscriptionValue([appIds.subscriptions.PLANNER_COMPARISON_CORE_IDS])).toEqual([]);
});

it('opens the map after importing and removes the save only after confirmation', async () => {
    const { runtime } = await setup();
    expect(screen.getByRole('heading', { name: 'StarRupture Interactive Map' })).toBeVisible();
    expect(screen.getByText('Experimental functionality')).toBeVisible();
    expect(screen.getByText(/Only tested with Update 2 QoL game data and .sav files from StarRupture 0.3.5/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Import save' })).toBeNull();
    await importSave('First world');
    expect(screen.getByRole('tab', { name: 'Map' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Map' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.queryByRole('tab', { name: 'First world' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rename' })).toBeNull();
    expect(screen.getByText('Last updated: 2026-04-03 13:00')).toBeVisible();
    expect(screen.queryByText(/Nominal capacity from configured recipes/)).toBeNull();
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Overview' })); });
    await interact(() => { fireEvent.click(screen.getByRole('button', { name: 'Open Core Workshop' })); });
    const coreDialog = await screen.findByRole('dialog', { name: 'Workshop' });
    expect(coreDialog).toBeVisible();
    await interact(() => { fireEvent.click(within(coreDialog).getByRole('button', { name: 'Close' })); });
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Update' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove save' }));
    expect(await screen.findByRole('heading', { name: 'StarRupture Interactive Map' })).toBeVisible();
    await waitFor(() => expect(createUkladTestHarness(runtime).getSubscriptionValue([appIds.subscriptions.SAVES_TABS])).toEqual([]));
    await importSave('Another world');
    expect(screen.getByRole('tab', { name: 'Map' })).toHaveAttribute('aria-selected', 'true');
    expect(createUkladTestHarness(runtime).getSubscriptionValue([appIds.subscriptions.SAVES_ACTIVE_WORKSPACE])?.name).toBe('Another world');
});

it('keeps the save import open through backdrop clicks and Escape until decoding finishes', async () => {
    let finish!: (save: ReturnType<typeof snapshotFixture>) => void;
    await setup(undefined, new Promise(resolve => { finish = resolve; }));
    fireEvent.change(screen.getByLabelText('Choose save file'), { target: { files: [saveFile('Keep reading')] } });
    const dialog = await screen.findByRole('dialog', { name: 'Import save' });
    expect(await within(dialog).findByRole('status')).toHaveTextContent('Keep reading.sav');
    expect(dialog).toHaveAttribute('closedby', 'none');

    await interact(() => { fireEvent.click(dialog); });
    expect(dialog).toBeVisible();
    const escape = new Event('cancel', { cancelable: true });
    await interact(() => { fireEvent(dialog, escape); });
    expect(escape.defaultPrevented).toBe(true);
    expect(dialog).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Cancel import' })).toBeDisabled();

    await act(async () => { finish(snapshotFixture()); });
    expect(await screen.findByRole('button', { name: 'Update' })).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
});

it('shows controlled read errors, cancellation, hydration failure and unsaved changes', async () => {
    const { runtime } = await setup(new SaveImportError('compression'));
    fireEvent.change(screen.getByLabelText('Choose save file'), { target: { files: [saveFile()] } });
    const dialog = await screen.findByRole('dialog', { name: 'Import save' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This save could not be unpacked');
    expect(dialog).toHaveAttribute('closedby', 'closerequest');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel import' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { runtime.dispatch([appIds.events.SAVES_STORAGE_FAILED, 'write']); });
    expect(await screen.findByRole('alert')).toHaveTextContent('Some changes could not be saved');
    expect(screen.queryByRole('button', { name: 'Retry saving' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Choose save file' })).toBeEnabled();
    await act(async () => { runtime.dispatch([appIds.events.SAVES_STORAGE_FAILED, 'load']); });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Your saves could not be loaded'));
    expect(screen.getByRole('button', { name: 'Choose save file' })).toBeDisabled();
});

it.each([
    ['file-size', 'Choose a .sav file no larger than 64 MiB.'],
    ['decoded-size', 'This save expands beyond the 1,024 MiB import limit when unpacked.'],
    ['complexity', 'Save import stopped at an internal limit.'],
    ['format', 'This file is not a supported StarRupture save.'],
    ['size-header', "The save's size information is invalid or does not match its contents."],
    ['size-mismatch', "The save's size information is invalid or does not match its contents."],
    ['declared-size', 'This file reports an unpacked size above the 1,024 MiB import limit.'],
    ['extension', 'SaveData.dat and .met files cannot be imported.'],
] as const)('explains the %s limit separately', async (code, message) => {
    await setup(new SaveImportError(code));
    fireEvent.change(screen.getByLabelText('Choose save file'), { target: { files: [saveFile()] } });
    const dialog = await screen.findByRole('dialog', { name: 'Import save' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    expect(within(dialog).getByText(/Limits: 64 MiB per file and 1,024 MiB after unpacking/)).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Copy error message' })).toBeEnabled();
});

it('copies header diagnostics delivered through the import effect without private file data', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const diagnostic = { phase: 'header', declaredBytes: 1_073_741_825, decodedBytes: 0, decodedLimitBytes: 1_073_741_824 } as const;
    await setup(new SaveImportError('declared-size', diagnostic));
    fireEvent.change(screen.getByLabelText('Choose save file'), { target: { files: [saveFile('private-world')] } });
    const dialog = await screen.findByRole('dialog', { name: 'Import save' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Its size information may be incorrect.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy error message' }));
    expect(await within(dialog).findByRole('status')).toHaveTextContent('Copied');
    const report = writeText.mock.calls[0][0];
    for (const line of ['error: declared-size', 'decode_phase: header', 'declared_bytes: 1073741825', 'decoded_bytes: 0', 'decoded_limit_bytes: 1073741824']) {
        expect(report).toContain(line);
    }
    expect(report).not.toContain('private-world');
});

it('copies the full diagnostic from a failed import and resets copy feedback on retry', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const diagnostic = { subcode: 'projection-chars', actual: 16_780_000, limit: 16_777_216 } as const;
    await setup(new SaveImportError('complexity', diagnostic));
    fireEvent.change(screen.getByLabelText('Choose save file'), { target: { files: [saveFile('private-world')] } });
    const dialog = await screen.findByRole('dialog', { name: 'Import save' });
    const error = await within(dialog).findByRole('alert');
    expect(error).toHaveTextContent('subcode: projection-chars');
    expect(error).toHaveTextContent('actual: 16780000');
    expect(error).toHaveTextContent('limit: 16777216');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy error message' }));
    expect(await within(dialog).findByRole('status')).toHaveTextContent('Copied');
    expect(writeText).toHaveBeenCalledWith('Rupture Planner\nSave import stopped at an internal limit.\n\nerror: complexity\nsubcode: projection-chars\nactual: 16780000\nlimit: 16777216');
    await interact(() => { fireEvent.change(within(dialog).getByLabelText('Choose save file'), { target: { files: [saveFile()] } }); });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('subcode: projection-chars');
    expect(within(dialog).queryByRole('status')).toBeNull();
});

it('retains the selected view across page remounts only for the current runtime session', async () => {
    const { runtime } = await setup();
    await importSave('Session world');
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Power networks' })); });
    const harness = createUkladTestHarness(runtime);
    await waitFor(() => expect(harness.getSubscriptionValue([appIds.subscriptions.SAVES_SELECTED_VIEW])).toBe('power-networks'));
    cleanup();
    render(<UkladProvider runtime={runtime}><MySavesPage /></UkladProvider>);
    expect(screen.getByRole('tab', { name: 'Power networks' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Power networks' })).toBeVisible();
    expect(PERSIST_KEYS.map(entry => typeof entry === 'string' ? entry : entry.key)).not.toContain('savesSelectedView');

    const nextSession = createAppRuntime();
    try {
        expect(createUkladTestHarness(nextSession).getState().savesSelectedView).toBe('map');
    } finally { nextSession.dispose(); }
});


it('accepts a dropped file and shows building visuals without production objectives', async () => {
    await setup();
    fireEvent.drop(screen.getByRole('region', { name: 'Save import' }), { dataTransfer: { files: [saveFile('Dropped world')] } });
    expect(await screen.findByRole('button', { name: 'Update' })).toBeVisible();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByLabelText('Save name')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Map' })).toHaveAttribute('aria-selected', 'true');
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Overview' })); });
    expect(screen.queryByText(/Review imported facts|Unrecognized entities|Mapping revision|Candidate buildings/)).toBeNull();
    const card = screen.getByRole('article', { name: 'Workshop' });
    expect(within(card).getByText(/^Lv\.1 · \d+ buildings$/)).toBeVisible();
    expect(within(card).getByRole('meter', { name: 'Heat' })).toHaveAttribute('aria-valuetext', expect.stringMatching(/ \/ 1,000$/));
    expect(within(card).queryByRole('region', { name: 'Energy' })).toBeNull();
    expect(within(card).getAllByText('Local extraction').length).toBeGreaterThan(0);
    expect(within(card).queryByRole('heading', { name: 'Local extraction' })).toBeNull();
    expect(within(card).getByText('Heat')).toBeVisible();
    expect(within(card).queryByText('Imported from other Cores')).toBeNull();
    expect(within(card).getByRole('button', { name: 'Open Core Workshop' })).toHaveAttribute('title', 'View buildings');
    expect(within(card).getByRole('button', { name: 'Open Core Workshop on map' })).toHaveAttribute('title', 'Open on map');
    expect(within(card).queryByAltText('Fabricator')).toBeNull();
    expect(within(card).getByRole('region', { name: 'Available resources' })).toHaveTextContent('Titanium Ore');
    expect(within(card).getByRole('region', { name: 'Sent to other Cores' })).toBeVisible();
    expect(within(card).getByAltText('Base Core')).toBeVisible();
    expect(within(card).queryByRole('region', { name: 'Production objective' })).toBeNull();
    within(card).getByRole('button', { name: 'Open Core Workshop' }).focus();
    await interact(() => { fireEvent.click(within(card).getByRole('button', { name: 'Open Core Workshop' })); });
    const dialog = await screen.findByRole('dialog', { name: 'Workshop' });
    expect(within(dialog).getByRole('heading', { name: 'Production' })).toBeVisible();
    expect(within(dialog).queryByRole('heading', { name: 'Energy' })).toBeNull();
    expect(within(dialog).queryByRole('heading', { name: 'Infrastructure' })).toBeNull();
    expect(within(dialog).queryByRole('meter')).toBeNull();
    const supplies = within(dialog).getByRole('region', { name: 'Incoming resources' });
    for (const purity of ['Impure', 'Normal', 'Pure']) {
        const extractor = within(supplies).getByText(`Node purity: ${purity}`).closest('article')!;
        expect(within(extractor).getByTitle('Max capacity')).toHaveTextContent('/min');
        expect(within(extractor).getByTitle('Max capacity')).toHaveStyle({ color: '#3b82f6' });
    }
    const production = within(dialog).getByRole('region', { name: 'Production' });
    const fabricators = within(production).getByRole('heading', { name: 'Fabricator v.2' }).closest('article')!;
    expect(fabricators).toHaveTextContent('5 buildings');
    expect(within(production).queryByText('Tube')).toBeNull();
    expect(within(dialog).getAllByRole('heading', { level: 3 }).map(heading => heading.textContent))
        .toEqual(['Incoming resources', 'Outgoing resources', 'Production']);
    await interact(() => { fireEvent.keyDown(within(dialog).getByRole('button', { name: 'Close' }), { key: 'Escape' }); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(card).getByRole('button', { name: 'Open Core Workshop' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Back to save overview' })).toBeNull();
    expect(screen.queryByText('Inputs')).toBeNull();
    expect(screen.queryByText('Outputs')).toBeNull();
});

it('requires one dropped save and leaves cancellation as a no-op', async () => {
    await setup();
    fireEvent.drop(screen.getByRole('region', { name: 'Save import' }), { dataTransfer: { files: [saveFile('one'), saveFile('two')] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Choose one save file at a time.');
    expect(screen.queryByRole('tab')).toBeNull();
});


it('separates supplies and Core shipments, expands buildings, omits corporation shipments and empty outgoing sections from cards', async () => {
    const save = transportFixture();
    save.itemData.Mass.entities['(ID=31)'].spawnData.transform.translation.x = 30;
    Object.assign(save.itemData.CrBuildingCustomNameSubsystem.customNames, { '(ID=20)': 'Ore dispatch', '(ID=30)': 'Ore intake' });
    Object.assign(save.itemData.Mass.entities, { '(ID=50)': saveEntity('Exporter/DA_Exporter.DA_Exporter', 0, [
        `/Script/Chimera.CrInventoryFragment(InputInventoryContainer=(Items=((ItemTypeFilter=(${JSON.stringify(heliumItemAsset)})))))`,
    ]) });
    await setup(undefined, save);
    await importSave('Logistics');
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Overview' })); });
    const sender = screen.getByRole('article', { name: 'Workshop' });
    const receiver = screen.getByRole('article', { name: 'Core 2' });
    const incoming = within(receiver).getByRole('region', { name: 'Available resources' });
    expect(incoming).toHaveTextContent('From Workshop · Ore dispatch');
    expect(incoming).toHaveTextContent('From Workshop · Cargo Dispatcher');
    expect(incoming).toHaveTextContent('480/min');
    const summary = within(incoming).getByText('Helium-3').closest('summary')!;
    expect(summary.parentElement).not.toHaveAttribute('open');
    fireEvent.click(summary);
    expect(summary.parentElement).toHaveAttribute('open');
    const breakdown = within(summary.parentElement!).getByRole('list', { name: 'Buildings' });
    expect(breakdown).toHaveTextContent('Ore intake');
    expect(breakdown).toHaveTextContent('From Workshop · Ore dispatch');
    expect(breakdown).toHaveTextContent('From Workshop · Cargo Dispatcher');
    const outgoing = within(sender).getByRole('region', { name: 'Sent to other Cores' });
    expect(outgoing).toHaveTextContent('To Core 2 · Ore intake');
    fireEvent.click(within(outgoing).getByText('Helium-3').closest('summary')!);
    expect(within(outgoing).getByRole('list', { name: 'Buildings' })).toHaveTextContent('To Core 2 · Ore intake');
    expect(outgoing).not.toHaveTextContent('Sent to corporations');
    expect(within(sender).queryByRole('region', { name: 'Sent to corporations' })).toBeNull();
    expect(within(receiver).queryByRole('region', { name: 'Sent to other Cores' })).toBeNull();
    expect(within(receiver).queryByText('No shipments to other Cores')).toBeNull();
    expect(within(sender).queryByRole('region', { name: 'Production objective' })).toBeNull();
    expect(within(sender).queryByText('Power network 7')).toBeNull();
    await interact(() => { fireEvent.click(within(receiver).getByRole('button', { name: 'Open Core Core 2' })); });
    const dialog = await screen.findByRole('dialog', { name: 'Core 2' });
    const resourceSection = within(dialog).getByRole('region', { name: 'Incoming resources' });
    expect(within(resourceSection).getAllByRole('article')).toHaveLength(2);
    expect(within(resourceSection).getAllByText('Helium-3')).toHaveLength(2);
    await interact(() => { fireEvent.click(within(dialog).getByRole('button', { name: 'Close' })); });
    expect(screen.queryByRole('dialog')).toBeNull();
});

it('groups launchers by item with combined colored rates while keeping cargo buildings separate', async () => {
    const save = transportFixture();
    const calcite = "/Game/Chimera/Items/I_CalciteSheets.I_CalciteSheets_C'/Game/Chimera/Items/I_CalciteSheets.Default__I_CalciteSheets_C'";
    for (const [index, item] of [heliumItemAsset, heliumItemAsset, calcite, null].entries()) {
        Object.assign(save.itemData.Mass.entities, { [`(ID=${50 + index})`]: saveEntity('Exporter/DA_Exporter.DA_Exporter', 0,
            item ? [`/Script/Chimera.CrInventoryFragment(InputInventoryContainer=(Items=((ItemTypeFilter=(${JSON.stringify(item)})))))`] : []) });
    }
    await setup(undefined, save);
    await importSave('Launchers');
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Overview' })); });
    await interact(() => { fireEvent.click(screen.getByRole('button', { name: 'Open Core Workshop' })); });
    const outgoing = within(screen.getByRole('dialog', { name: 'Workshop' })).getByRole('region', { name: 'Outgoing resources' });
    const launcherCards = within(outgoing).getAllByRole('heading', { name: 'Orbital Cargo Launcher' }).map(heading => heading.closest('article')!);
    expect(launcherCards).toHaveLength(3);
    const helium = launcherCards.find(card => card.textContent?.includes('Helium-3'))!;
    expect(helium).toHaveTextContent('2 launchers');
    expect(within(helium).getByTitle('Max capacity')).toHaveTextContent('20/min');
    expect(within(helium).getByTitle('Max capacity')).toHaveStyle({ color: '#3b82f6' });
    const otherItem = launcherCards.find(card => card.textContent?.includes('Calcite Sheets'))!;
    expect(otherItem).toHaveTextContent('1 launcher');
    expect(otherItem).toHaveTextContent('10/min');
    expect(launcherCards.find(card => card.textContent?.includes('Item unavailable'))).toBeDefined();
    expect(within(outgoing).getAllByRole('heading', { name: 'Cargo Dispatcher' })).toHaveLength(3);
});

it('updates the existing workspace without adding another or changing its identity', async () => {
    const save = snapshotFixture();
    const { runtime } = await setup(undefined, save);
    await importSave('My world');
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Overview' })); });
    const before = createUkladTestHarness(runtime).getSubscriptionValue([appIds.subscriptions.SAVES_ACTIVE_WORKSPACE])!;
    save.itemData.BaseCoreReplicationHelperSaveData.baseCoreSaveData[0].upgradeLevel = 2;
    save.timestamp = '20260404153000';
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog', { name: 'Update save' });
    fireEvent.change(within(dialog).getByLabelText('Choose save file'), { target: { files: [saveFile('New filename')] } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(createUkladTestHarness(runtime).getSubscriptionValue([appIds.subscriptions.SAVES_TABS])).toHaveLength(1);
    expect(createUkladTestHarness(runtime).getSubscriptionValue([appIds.subscriptions.SAVES_ACTIVE_WORKSPACE])).toMatchObject({ id: before.id, name: 'My world' });
    expect(screen.getByText('Last updated: 2026-04-04 15:30')).toBeVisible();
    expect(within(screen.getByRole('article', { name: 'Workshop' })).getByText(/^Lv\.3 · \d+ buildings$/)).toBeVisible();
    expect(within(screen.getByRole('article', { name: 'Workshop' })).getByRole('meter', { name: 'Heat' })).toHaveAttribute('aria-valuetext', expect.stringMatching(/ \/ 4,000$/));
});

it('previews one Core per power network and opens Core details from an expanded card', async () => {
    const save = saveFixture();
    await setup(undefined, save);
    await importSave('Power world');
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Power networks' })); });
    const panel = screen.getByRole('tabpanel', { name: 'Power networks' });
    expect(within(panel).getAllByRole('article')).toHaveLength(3);
    const shared = within(within(panel).getByRole('article', { name: 'Power network 9' }));
    expect(shared.getByText('2 Cores · 2 buildings')).toBeVisible();
    expect(shared.getByRole('row', { name: 'Workshop 1' })).toBeVisible();
    expect(shared.queryByRole('row', { name: 'Core 2 1' })).toBeNull();
    expect(within(panel).getByRole('article', { name: 'Power network 7' })).toHaveTextContent('1 Core · 0 buildings');
    expect(within(panel).getByRole('article', { name: 'Power network 8' })).toHaveTextContent('1 Core · 0 buildings');
    expect(within(panel).getAllByRole('button', { name: /Show .* more/ })).toHaveLength(1);
    fireEvent.click(shared.getByRole('button', { name: 'Show 1 more', expanded: false }));
    expect(shared.getByRole('row', { name: 'Core 2 1' })).toBeVisible();
    await interact(() => { fireEvent.click(shared.getByRole('button', { name: 'Open Core Core 2' })); });
    expect(screen.getByRole('tab', { name: 'Power networks' })).toHaveAttribute('aria-selected', 'true');
    const coreDialog = await screen.findByRole('dialog', { name: 'Core 2' });
    expect(coreDialog).toBeVisible();
    await interact(() => { fireEvent.click(within(coreDialog).getByRole('button', { name: 'Close' })); });
    fireEvent.click(shared.getByRole('button', { name: 'Show less', expanded: true }));
    expect(shared.queryByRole('row', { name: 'Core 2 1' })).toBeNull();

    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Power networks' })); });
    expect(within(screen.getByRole('tabpanel', { name: 'Power networks' })).getAllByRole('article')).toHaveLength(3);
    // Re-importing updates the derived counts while this tab is selected.
    save.itemData.Mass.electricitySubsystemState.nodeData['(UId=(ID=10))'].subGraph.subGraphId = 8;
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog', { name: 'Update save' });
    fireEvent.change(within(dialog).getByLabelText('Choose save file'), { target: { files: [saveFile()] } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const updated = screen.getByRole('article', { name: 'Power network 9' });
    expect(within(updated).getByText('1 Core · 1 building')).toBeVisible();
    expect(within(updated).queryByRole('button', { name: 'Open Core Workshop' })).toBeNull();
    expect(within(screen.getByRole('article', { name: 'Power network 8' })).getByRole('row', { name: 'Workshop 1' })).toBeVisible();
});

it('shows storage quantities by Core and replaces them when a save is updated', async () => {
    const save = storageFixture();
    save.itemData.Mass.entities['(ID=53)'].fragmentValues = ['/Script/Chimera.CrInventoryFragment(MainInventoryContainer=(Items=((SlotID=(ID=1)))))'];
    save.itemData.Mass.entities['(ID=54)'].fragmentValues[0] = save.itemData.Mass.entities['(ID=54)'].fragmentValues[0].replace('Count=2)', 'Count=100)');
    await setup(undefined, save);
    await importSave('Warehouse world');
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Storage' })); });
    const workshop = within(screen.getByRole('article', { name: 'Workshop' }));
    expect(workshop.getByText('2 storage buildings · 53 items')).toBeVisible();
    expect(workshop.queryByText('Space available')).toBeNull();
    expect(workshop.queryByText(/units? free/)).toBeNull();
    expect(workshop.getAllByRole('columnheader').map(header => header.textContent)).toEqual(['Item', 'Buildings with room', 'Stored / capacity']);
    const helium = within(workshop.getByRole('row', { name: /^Helium-3/ }));
    expect(helium.getByRole('cell', { name: '2/2' })).toBeVisible();
    expect(helium.getByRole('cell', { name: '42 / 300' })).toBeVisible();
    expect(helium.queryByText('Full')).toBeNull();
    expect(within(workshop.getByRole('row', { name: /^Calcite Sheets/ })).getByRole('cell', { name: '11 / 200' })).toBeVisible();
    expect(within(screen.getByRole('article', { name: 'Core 2' })).getByText('Storage is empty.')).toBeVisible();
    expect(within(screen.getByRole('article', { name: 'Core 2' })).getByText('1 flexible slot')).toBeVisible();
    const shared = within(screen.getByRole('article', { name: 'Shared across Workshop + Core 2' }));
    expect(within(shared.getByRole('row', { name: /^Calcite Sheets/ })).getByRole('cell', { name: '1/1' })).toBeVisible();
    expect(within(shared.getByRole('row', { name: /^Helium-3/ })).queryByText('Full')).toBeNull();
    const unassigned = within(screen.getByRole('article', { name: 'Unassigned Core' }));
    expect(unassigned.queryByText('Storage full')).toBeNull();
    expect(screen.queryByText('All storage was full when the game was saved.')).toBeNull();

    save.itemData.Mass.entities['(ID=50)'].fragmentValues = [];
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog', { name: 'Update save' });
    fireEvent.change(within(dialog).getByLabelText('Choose save file'), { target: { files: [saveFile()] } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(workshop.getByRole('row', { name: 'Helium-3 5' })).toBeVisible();
    expect(workshop.getByText('Some storage quantities could not be read.')).toBeVisible();
    expect(workshop.getByText('Available space is unknown.')).toBeVisible();
    expect(workshop.queryByText(/53 items/)).toBeNull();
});

it('previews rows per storage card and filters the full inventory by item name', async () => {
    const save = storageFixture();
    const slots = [...extractionContext.mappings.items.keys()].slice(0, 12)
        .map(asset => `(Item=(ItemDataBase="${asset}",Count=1))`);
    const inventory = (count: number) => [`/Script/Chimera.CrInventoryFragment(MainInventoryContainer=(Items=(${slots.slice(0, count).join(',')})))`];
    save.itemData.Mass.entities['(ID=52)'].fragmentValues = inventory(12);
    save.itemData.Mass.entities['(ID=53)'].fragmentValues = inventory(5);
    save.itemData.Mass.entities['(ID=54)'].fragmentValues = inventory(8);
    await setup(undefined, save);
    await importSave('Large warehouse');
    await interact(() => { fireEvent.click(screen.getByRole('tab', { name: 'Storage' })); });

    const shared = within(screen.getByRole('article', { name: 'Shared across Workshop + Core 2' }));
    const unassigned = within(screen.getByRole('article', { name: 'Unassigned Core' }));
    expect(within(screen.getByRole('article', { name: 'Core 2' })).queryByRole('button')).toBeNull();
    expect(shared.getAllByRole('rowheader')).toHaveLength(5);
    fireEvent.click(shared.getByRole('button', { name: 'Show 7 more', expanded: false }));
    expect(shared.getAllByRole('rowheader')).toHaveLength(12);
    expect(unassigned.getAllByRole('rowheader')).toHaveLength(5);
    expect(unassigned.getByRole('button', { name: 'Show 3 more', expanded: false })).toBeVisible();
    fireEvent.click(shared.getByRole('button', { name: 'Show less', expanded: true }));
    expect(shared.getAllByRole('rowheader')).toHaveLength(5);

    const search = screen.getByRole('searchbox', { name: 'Find item' });
    expect(shared.queryByRole('rowheader', { name: 'Calcium Powder' })).toBeNull();
    fireEvent.change(search, { target: { value: '  cIuM PoW  ' } });
    expect(await shared.findByRole('rowheader', { name: 'Calcium Powder' })).toBeVisible();
    expect(shared.getAllByRole('rowheader')).toHaveLength(1);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    fireEvent.change(search, { target: { value: 'a' } });
    expect(shared.getAllByRole('rowheader').length).toBeGreaterThan(5);
    expect(shared.queryByRole('button')).toBeNull();
    fireEvent.change(search, { target: { value: 'missing material' } });
    expect(screen.getByText('No matching items.')).toBeVisible();
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(search).toHaveValue('');
    const restored = within(screen.getByRole('article', { name: 'Shared across Workshop + Core 2' }));
    expect(restored.getAllByRole('rowheader')).toHaveLength(5);
    expect(restored.getByRole('button', { name: 'Show 7 more' })).toBeVisible();
});

it('supports keyboard navigation across all save views and their empty states', async () => {
    const save = saveFixture();
    save.itemData.Mass.electricitySubsystemState.nodeData = {} as typeof save.itemData.Mass.electricitySubsystemState.nodeData;
    await setup(undefined, save);
    await importSave('No networks');
    const overview = screen.getByRole('tab', { name: 'Overview' });
    const map = screen.getByRole('tab', { name: 'Map' });
    const networks = screen.getByRole('tab', { name: 'Power networks' });
    const storage = screen.getByRole('tab', { name: 'Storage' });
    const plans = screen.getByRole('tab', { name: 'Factory plans' });
    await interact(() => { fireEvent.keyDown(map, { key: 'End' }); });
    expect(plans).toHaveFocus();
    expect(screen.getByRole('tabpanel', { name: 'Factory plans' })).toHaveTextContent('No power networks with final products were found in this save.');
    await interact(() => { fireEvent.keyDown(plans, { key: 'ArrowLeft' }); });
    const personal = screen.getByRole('tab', { name: 'Personal storage' });
    expect(personal).toHaveFocus();
    expect(screen.getByRole('tabpanel', { name: 'Personal storage' })).toHaveTextContent('No personal storage found in this save.');
    await interact(() => { fireEvent.keyDown(personal, { key: 'ArrowLeft' }); });
    expect(storage).toHaveFocus();
    expect(storage).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('No storage buildings found in this save.')).toBeVisible();
    await interact(() => { fireEvent.keyDown(storage, { key: 'ArrowRight' }); });
    expect(personal).toHaveFocus();
    await interact(() => { fireEvent.keyDown(personal, { key: 'ArrowRight' }); });
    expect(plans).toHaveFocus();
    await interact(() => { fireEvent.keyDown(plans, { key: 'ArrowRight' }); });
    expect(map).toHaveFocus();
    await interact(() => { fireEvent.keyDown(map, { key: 'ArrowLeft' }); });
    expect(plans).toHaveFocus();
    await interact(() => { fireEvent.keyDown(plans, { key: 'Home' }); });
    expect(map).toHaveFocus();
    await interact(() => { fireEvent.keyDown(map, { key: 'ArrowRight' }); });
    expect(overview).toHaveFocus();
    await interact(() => { fireEvent.keyDown(overview, { key: 'ArrowRight' }); });
    expect(networks).toHaveFocus();
    expect(screen.getByRole('tabpanel', { name: 'Power networks' })).toHaveTextContent('No power networks found in this save.');
});
