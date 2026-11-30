import type { PlannerResource, PlannerResourceSummary, PlannerResourcePicker, PlannerResourceSelection, PlannerResourceFit, PlannerBuildingComparison } from '@/features/planner/resources';
import type { MapDisplaySettings, MapLayers } from '@/features/saves/map-preferences';
import type { SaveGameData } from '@/features/saves/game-data';
import type { FactoryPlans } from '@/features/saves/factory-plans';
import type { SaveMap } from '@/features/saves/map';
import type { MapBuildingType } from '@/features/saves/map-filter';
import type { UiText } from '@/shared/i18n/core';
import type { RecipePresetState } from '@/features/planner/recipe-presets';
import type { ArchiveSelection, PlannerArchive, TransferStatus } from '@/features/data-transfer/archive';
import type { PlannerViewport, PlannerTab, PlannerMode, PlannerView } from '@/features/planner/state';
import type { UkladContracts } from '@ukladjs/core/vanilla';
import type { BuildingConnection, ConnectionReference, LinkedInputReference } from '@/features/bases/types';
import type {
    AppState,
    AppVersionedGameData,
    BaseBuilding,
    BaseCardSectionKey,
    BaseDetailTab,
    Building,
    BuildingsByIdMap,
    CorporationLevelSelection,
    Production,
    TabType,
} from '@/app/uklad/model';
import type { ItemRecipe } from '@/features/buildings/recipe-utils';
import type { DataVersion } from '@/features/app-shell/data-version';
import type { ItemTableData, ItemsHelperLookups } from '@/features/items/types';
import type { CorporationWithStats } from '@/features/corporations/types';
import type {
    BaseDefenseBuilding,
    BaseDetailStats,
    BaseInputItem,
    BaseLogisticsViewModel,
    BaseOutputItem,
    BaseProductionTable,
    BuildingCoverageRow,
    BuildingSectionBuilding,
    BuildingSectionStats,
    BuildingSectionType,
    MaterialBalanceRow,
    MyBasesStats,
    PlanSummaryRow,
    LinkableOutputItem,
    LinkableInputItem,
    ProductionPlanRequirementsStatus,
    ProductionPlanSectionStats,
    ProductionPlanSectionViewModel,
} from '@/features/bases/types';
import type {
    CorporationLevelInfo,
    PlannerDetailedStats,
    PlannerStatsBuildingRow,
    PlannerRecipeOptionsItem,
    ProductionFlowResult,
    PlannerProductionFlowResult,
    RawMaterialDeficitWithName,
} from '@/features/planner/types';
import type { PlannerFlowGraph } from '@/features/planner/flow-graph';
import { appIds, stateKeys } from './catalog';
import type { SaveFileSource } from '@/features/saves/reader';
import type { SaveSnapshot } from '@/features/saves/snapshot';
import type { SaveImportDiagnostic, SaveImportErrorCode } from '@/features/saves/import-error';
import type { SaveImportMetrics, SaveImportTelemetry } from '@/features/saves/import-telemetry';
import type { SaveMapViewport, SaveView, SaveImportRequest, SaveImportState, SaveWorkspace, SaveWorkspaceSelection, SaveStorageError } from '@/features/saves/types';
import type { SaveCoreOverview, SaveOverview } from '@/features/saves/overview';
import type { LockerGroup } from '@/features/saves/personal-storage';
import type { SaveStorageGroup } from '@/features/saves/storage-inventory';

export interface ConfirmationDialogOptions {
    confirmLabel?: UiText;
    cancelLabel?: UiText;
    confirmButtonClass?: string;
    onCancel?: () => void;
}

export interface UpdateOutputPlanLinkPayload {
    sourceProductionId?: string | null;
    allocationMode?: BaseBuilding['allocationMode'];
    requestedRatePerMinute?: number | null;
    capacityPerMinute?: number | null;
    priority?: number | null;
}

type CorporationsStatsSummary = {
    totalCorporations: number;
    totalLevels: number;
    totalCost: number;
};

type PlannerStatsSummary = {
    totalBuildings: number;
    totalEnergy: number;
    totalHotness: number;
};

type PlannerFlowGraphResult = Pick<PlannerFlowGraph, 'nodes' | 'edges'>
    & Partial<Pick<PlannerFlowGraph, 'items'>>;

type ProductionPlanModalFormValues = {
    defaultName: string;
    currentSelectedItemId: string;
    currentTargetAmount: number;
    defaultSelectedCorporationLevel: AppState['productionPlanModalState']['selectedCorporationLevel'];
    selectedItemName: string;
    matchInputs: boolean;
};

type ProductionPlanModalInputSelectorData = {
    inputItems: (BaseInputItem & { removesBuildingOnDeselect: boolean })[];
    selectedInputIds: string[];
};

/**
 * The runtime's complete vocabulary. Feature contracts stay here so handlers,
 * effects, and hooks always agree on one application graph.
 *
 * Every application identifier is closed over by the catalog and described
 * here, so feature modules share one typed reactive graph.
 */
export interface AppContracts extends UkladContracts {
    state: {
        [stateKeys.appAvailableVersion]: string | null;
        [stateKeys.savesBuildingCatalog]: AppState['savesBuildingCatalog'];
        [stateKeys.savesImport]: SaveImportState;
        [stateKeys.savesWorkspaces]: Record<string, SaveWorkspace>;
        [stateKeys.savesWorkspaceOrder]: string[];
        [stateKeys.savesActiveWorkspaceId]: string | null;
        [stateKeys.savesSelectedView]: SaveView;
        [stateKeys.savesMapSelectedNodes]: Record<string, number>;
        [stateKeys.savesMapDisplay]: MapDisplaySettings;
        [stateKeys.savesMapLayers]: MapLayers;
        [stateKeys.savesMapBuildingFilters]: Record<string, string[]>;
        [stateKeys.savesMapViewports]: Record<string, SaveMapViewport>;
        [stateKeys.savesSelections]: Record<string, SaveWorkspaceSelection>;
        [stateKeys.savesStorageError]: SaveStorageError;
        [stateKeys.dataTransferPreview]: PlannerArchive | null;
        [stateKeys.dataTransferStatus]: TransferStatus | null;
        [stateKeys.appDataVersion]: AppState['appDataVersion'];
        [stateKeys.appDataVersions]: AppState['appDataVersions'];
        [stateKeys.appVersionedData]: AppState['appVersionedData'];
        [stateKeys.itemsList]: AppState['itemsList'];
        [stateKeys.itemsById]: AppState['itemsById'];
        [stateKeys.itemsSelectedCategory]: AppState['itemsSelectedCategory'];
        [stateKeys.itemsCodexSelectedCategory]: AppState['itemsCodexSelectedCategory'];
        [stateKeys.itemsSelectedBuilding]: AppState['itemsSelectedBuilding'];
        [stateKeys.itemsCodexSelectedBuilding]: AppState['itemsCodexSelectedBuilding'];
        [stateKeys.itemsSearchTerm]: AppState['itemsSearchTerm'];
        [stateKeys.itemsCodexSearchTerm]: AppState['itemsCodexSearchTerm'];
        [stateKeys.itemsCategories]: AppState['itemsCategories'];
        [stateKeys.buildingsList]: AppState['buildingsList'];
        [stateKeys.corporationsList]: AppState['corporationsList'];
        [stateKeys.uiLocale]: AppState['uiLocale'];
        [stateKeys.uiTheme]: AppState['uiTheme'];
        [stateKeys.uiGameDataLoadPending]: AppState['uiGameDataLoadPending'];
        [stateKeys.uiActiveTab]: AppState['uiActiveTab'];
        [stateKeys.uiConfirmationDialog]: AppState['uiConfirmationDialog'];
        [stateKeys.plannerComparisonCoreIds]: number[];
        [stateKeys.plannerPinnedNodes]: Record<string, string>;
        [stateKeys.plannerViewports]: Record<string, PlannerViewport>;
        [stateKeys.plannerTabs]: AppState['plannerTabs'];
        [stateKeys.plannerActiveTabId]: AppState['plannerActiveTabId'];
        [stateKeys.plannerTabCreation]: AppState['plannerTabCreation'];
        [stateKeys.plannerTargetWarning]: AppState['plannerTargetWarning'];
        [stateKeys.pinnedRecipeSelections]: AppState['pinnedRecipeSelections'];
        [stateKeys.recipeAlternativePresets]: AppState['recipeAlternativePresets'];
        [stateKeys.basesMode]: AppState['basesMode'];
        [stateKeys.basesList]: AppState['basesList'];
        [stateKeys.energyGroups]: AppState['energyGroups'];
        [stateKeys.basesCardCollapsedSections]: AppState['basesCardCollapsedSections'];
        [stateKeys.basesSelectedBaseId]: AppState['basesSelectedBaseId'];
        [stateKeys.basesSelectedDetailTab]: AppState['basesSelectedDetailTab'];
        [stateKeys.basesDetailsExpanded]: boolean;
        [stateKeys.productionPlanModalState]: AppState['productionPlanModalState'];
    };
    events: {
        [appIds.events.APP_UPDATE_AVAILABLE]: [version: string | null];
        [appIds.events.APP_RELOAD_FOR_UPDATE]: [];
        [appIds.events.PLANNER_ADD_MANUAL_RESOURCE]: [itemId: string, ratePerMinute: number];
        [appIds.events.PLANNER_SET_RESOURCE_RATE]: [id: string, ratePerMinute: number];
        [appIds.events.PLANNER_SET_RESOURCE_ENABLED]: [id: string, enabled: boolean];
        [appIds.events.PLANNER_REMOVE_RESOURCE]: [id: string];
        [appIds.events.PLANNER_IMPORT_CORE_RESOURCES]: [workspaceId: string, snapshotKey: string, selections: PlannerResourceSelection[]];
        [appIds.events.PLANNER_OPEN_FACTORY_PLAN]: [workspaceId: string, snapshotKey: string, networkId: number, tabId: string, name: string, view: PlannerView];
        [appIds.events.PLANNER_APPLY_RESOURCE_FIT]: [];
        [appIds.events.PLANNER_SET_COMPARISON_CORES]: [workspaceId: string, snapshotKey: string, coreIds: number[]];
        [appIds.events.PLANNER_CLEAR_BUILDING_COMPARISON]: [];

        [appIds.events.SAVES_STORAGE_FAILED]: [error: Exclude<SaveStorageError, null>];
        [appIds.events.SAVES_OPEN_DEMO]: [name: string];
        [appIds.events.SAVES_IMPORT_OPEN]: [workspaceId?: string];
        [appIds.events.SAVES_IMPORT_CLOSE]: [];
        [appIds.events.SAVES_IMPORT_READ]: [file: SaveFileSource];
        [appIds.events.SAVES_IMPORT_READY]: [requestId: number, report: SaveSnapshot, metrics?: SaveImportMetrics];
        [appIds.events.SAVES_IMPORT_FAILED]: [requestId: number, error: SaveImportErrorCode, diagnostic?: SaveImportDiagnostic, metrics?: SaveImportMetrics];
        [appIds.events.SAVES_SELECT_WORKSPACE]: [workspaceId: string];
        [appIds.events.SAVES_RENAME_WORKSPACE]: [workspaceId: string, name: string];
        [appIds.events.SAVES_REMOVE_WORKSPACE]: [workspaceId: string];
        [appIds.events.SAVES_SELECT_MAP_NODE]: [workspaceId: string, nodeId: number | null];
        [appIds.events.SAVES_SET_MAP_DISPLAY]: [display: MapDisplaySettings];
        [appIds.events.SAVES_SET_MAP_LAYERS]: [layers: MapLayers];
        [appIds.events.SAVES_SET_MAP_BUILDING_FILTER]: [workspaceId: string, buildingTypeIds: string[] | null];
        [appIds.events.SAVES_SELECT_VIEW]: [view: SaveView];
        [appIds.events.SAVES_SET_MAP_VIEWPORT]: [workspaceId: string, x: number, y: number, zoom: number];
        [appIds.events.SAVES_SELECT_CORE]: [workspaceId: string, coreId: number | null];
        [appIds.events.SAVES_OPEN_CORE_ON_MAP]: [workspaceId: string, coreId: number];
        [appIds.events.PLANNER_SET_EXTERNAL_INPUT]: [itemId: string, amount: number];
        [appIds.events.PLANNER_REMOVE_EXTERNAL_INPUT]: [itemId: string];
        [appIds.events.PRODUCTION_PLAN_ADD_INPUT]: [baseId: string, planId: string, itemId: string, amount: number, buildingTypeId: string, name?: string, description?: string];
        [appIds.events.PRODUCTION_PLAN_LINK_OUTPUT_INPUT]: [baseId: string, planId: string, sourceBaseId: string, sourceOutputBuildingId: string, targetBuildingTypeId?: string, name?: string, description?: string];
        [appIds.events.PRODUCTION_PLAN_REMOVE_INPUT]: [baseId: string, planId: string, inputId: string];
        [appIds.events.DATA_TRANSFER_EXPORT]: [selection: ArchiveSelection];
        [appIds.events.DATA_TRANSFER_PREVIEW_IMPORT]: [text: string];
        [appIds.events.DATA_TRANSFER_IMPORT_READY]: [archive: PlannerArchive];
        [appIds.events.DATA_TRANSFER_CANCEL_IMPORT]: [];
        [appIds.events.DATA_TRANSFER_CONFIRM_IMPORT]: [selection?: ArchiveSelection];
        [appIds.events.DATA_TRANSFER_SET_STATUS]: [status: TransferStatus | null];
        [appIds.events.PLANNER_RENAME_TAB]: [id: string, name: string];
        [appIds.events.PLANNER_DUPLICATE_TAB]: [sourceId: string, id: string];
        [appIds.events.APP_INIT]: [];
        [appIds.events.APP_REQUEST_LOAD_GAME_DATA]: [version: DataVersion];
        [appIds.events.APP_GAME_DATA_LOAD_FAILED]: [];
        [appIds.events.APP_SET_DATA_VERSION]: [version: DataVersion, bundle?: AppVersionedGameData];
        [appIds.events.UI_SET_LOCALE]: [locale: string];
        [appIds.events.UI_SET_THEME]: [theme: 'light' | 'dark'];
        [appIds.events.UI_SET_ACTIVE_TAB]: [tab: TabType];
        [appIds.events.UI_SHOW_CONFIRMATION_DIALOG]: [title: UiText, message: UiText, onConfirm: () => void, options?: ConfirmationDialogOptions];
        [appIds.events.UI_CLOSE_CONFIRMATION_DIALOG]: [];
        [appIds.events.ITEMS_CODEX_SET_SELECTED_CATEGORY]: [value: string];
        [appIds.events.ITEMS_CODEX_SET_SELECTED_BUILDING]: [value: string];
        [appIds.events.ITEMS_CODEX_SET_SEARCH_TERM]: [value: string];
        [appIds.events.ITEMS_SET_SELECTED_CATEGORY]: [category: string];
        [appIds.events.ITEMS_SET_SELECTED_BUILDING]: [building: string];
        [appIds.events.ITEMS_SET_SEARCH_TERM]: [searchTerm: string];
        [appIds.events.PLANNER_SET_GROUP_BY_STAGE]: [enabled: boolean];
        [appIds.events.PLANNER_SET_FLOW_DIRECTION]: [direction: PlannerTab['flowDirection']];
        [appIds.events.PLANNER_REQUEST_TAB_CREATION]: [];
        [appIds.events.PLANNER_CANCEL_TAB_CREATION]: [];
        [appIds.events.PLANNER_CREATE_TAB]: [id: string, name: string, mode: PlannerMode, view?: PlannerView];
        [appIds.events.PLANNER_SELECT_TAB]: [id: string];
        [appIds.events.PLANNER_CLOSE_TAB]: [id: string];
        [appIds.events.PLANNER_SET_PINNED_NODE]: [tabId: string, nodeId: string | null];
        [appIds.events.PLANNER_SET_VIEWPORT]: [tabId: string, x: number, y: number, zoom: number];
        [appIds.events.PLANNER_SET_NODE_POSITIONS]: [tabId: string, positions: PlannerTab['nodePositions']];
        [appIds.events.PLANNER_RESET_NODE_POSITIONS]: [tabId: string];
        [appIds.events.PLANNER_SET_ACTIVE_VIEW]: [view: PlannerView];
        [appIds.events.PLANNER_DISMISS_TARGET_WARNING]: [];
        [appIds.events.PLANNER_ADD_TARGET]: [itemId: string];
        [appIds.events.PLANNER_REMOVE_TARGET]: [itemId: string];
        [appIds.events.PLANNER_SET_MULTI_TARGET_AMOUNT]: [itemId: string, amount: number];
        [appIds.events.PLANNER_OPEN_ITEM]: [itemId: string, corporationLevel?: CorporationLevelSelection];
        [appIds.events.PLANNER_SET_SELECTED_ITEM]: [itemId: string | null];
        [appIds.events.PLANNER_SET_SELECTED_CORPORATION_LEVEL]: [level: CorporationLevelSelection | null];
        [appIds.events.PLANNER_SET_RECIPE_SELECTION]: [itemId: string, recipeKey: string | null];
        [appIds.events.PLANNER_SET_RECIPE_SELECTIONS]: [selections: Record<string, string>];
        [appIds.events.PLANNER_SET_TARGET_AMOUNT]: [targetAmount: number];
        [appIds.events.RECIPE_ALTERNATIVES_SET_DEFAULTS]: [selections: Record<string, string>];
        [appIds.events.RECIPE_ALTERNATIVES_INITIALIZE_PRESETS]: [];
        [appIds.events.RECIPE_ALTERNATIVES_RENAME_PRESET]: [presetId: string, name: string];
        [appIds.events.RECIPE_ALTERNATIVES_SAVE_PRESET]: [name: string, selections: Record<string, string>, makeDefault?: boolean];
        [appIds.events.RECIPE_ALTERNATIVES_SET_DEFAULT_PRESET]: [presetId: string];
        [appIds.events.RECIPE_ALTERNATIVES_DELETE_PRESET]: [presetId: string];
        [appIds.events.BASES_CREATE_BASE]: [name: string];
        [appIds.events.BASES_UPDATE_BASE_NAME]: [baseId: string, name: string];
        [appIds.events.BASES_DELETE_BASE]: [baseId: string];
        [appIds.events.BASES_OPEN_BASE]: [baseId: string, tab?: BaseDetailTab];
        [appIds.events.BASES_SET_SELECTED_BASE]: [baseId: string | null];
        [appIds.events.BASES_SET_DETAIL_TAB]: [tab: BaseDetailTab];
        [appIds.events.BASES_SET_MODE]: [mode: NonNullable<AppState['basesMode']>];
        [appIds.events.BASES_SET_DETAILS_EXPANDED]: [expanded: boolean];
        [appIds.events.BASES_SET_CORE_LEVEL]: [level: number];
        [appIds.events.BASES_ADD_BUILDING]: [baseId: string, buildingTypeId: string, sectionType: string, name?: string, description?: string];
        [appIds.events.BASES_DUPLICATE_BUILDING]: [baseId: string, buildingId: string, newBuildingId: string];
        [appIds.events.BASES_ADD_BUILDINGS]: [baseId: string, buildingTypeId: string, sectionType: string, count: number, name?: string, description?: string, selectedItemId?: string | null, ratePerMinute?: number | null, linkedOutput?: BaseBuilding['linkedOutput'] | null, sourceProductionId?: string | null, allocationMode?: BaseBuilding['allocationMode'] | null, requestedRatePerMinute?: number | null, capacityPerMinute?: number | null, priority?: number | null, linkedInputRef?: LinkedInputReference | null];
        [appIds.events.BASES_SET_BUILDING_SECTION_TYPE_COUNT]: [baseId: string, buildingTypeId: string, sectionType: BuildingSectionType, targetCount: number];
        [appIds.events.BASES_REMOVE_BUILDING]: [buildingId: string];
        [appIds.events.BASES_UPDATE_BUILDING_DETAILS]: [baseId: string, buildingId: string, name: string, description: string];
        [appIds.events.BASES_UPDATE_BUILDING_ITEM_SELECTION]: [baseId: string, buildingId: string, itemId: string | null, ratePerMinute: number | null];
        [appIds.events.BASES_UPDATE_BUILDING_LINKED_OUTPUT]: [baseId: string, buildingId: string, sourceBaseId: string, sourceOutputBuildingId: string];
        [appIds.events.BASES_DISCONNECT_CONNECTIONS]: [connections: BuildingConnection[]];
        [appIds.events.BASES_UPDATE_OUTPUT_PLAN_LINK]: [baseId: string, buildingId: string, payload: UpdateOutputPlanLinkPayload];
        [appIds.events.BASES_TOGGLE_CARD_SECTION_COLLAPSED]: [baseId: string, section: BaseCardSectionKey];
        [appIds.events.BASES_SET_ENERGY_GROUP]: [baseId: string, groupId: string | null];
        [appIds.events.ENERGY_GROUP_CREATE]: [name: string, assignBaseId?: string];
        [appIds.events.ENERGY_GROUP_DELETE]: [groupId: string];
        [appIds.events.ENERGY_GROUP_RENAME]: [groupId: string, name: string];
        [appIds.events.PRODUCTION_PLAN_DELETE_SECTION]: [baseId: string, sectionId: string];
        [appIds.events.PRODUCTION_PLAN_ACTIVATE_SECTION]: [baseId: string, sectionId: string];
        [appIds.events.PRODUCTION_PLAN_DEACTIVATE_SECTION]: [baseId: string, sectionId: string];
        [appIds.events.PRODUCTION_PLAN_ADD_BUILDINGS_TO_BASE]: [baseId: string, planId: string, mode: 'all' | 'missing'];
        [appIds.events.PRODUCTION_PLAN_MODAL_OPEN]: [editSectionId?: string | null];
        [appIds.events.PRODUCTION_PLAN_MODAL_CLOSE]: [];
        [appIds.events.PRODUCTION_PLAN_MODAL_SET_NAME]: [name: string];
        [appIds.events.PRODUCTION_PLAN_MODAL_SET_SELECTED_ITEM]: [itemId: string];
        [appIds.events.PRODUCTION_PLAN_MODAL_SET_TARGET_AMOUNT]: [amount: number];
        [appIds.events.PRODUCTION_PLAN_MODAL_SET_SELECTED_CORPORATION_LEVEL]: [level: CorporationLevelSelection | null];
        [appIds.events.PRODUCTION_PLAN_MODAL_SET_RECIPE_SELECTION]: [itemId: string, recipeKey: string | null];
        [appIds.events.PRODUCTION_PLAN_MODAL_SET_RECIPE_SELECTIONS]: [selections: Record<string, string>];
        [appIds.events.PRODUCTION_PLAN_MODAL_TOGGLE_INPUT]: [baseBuildingId: string];
        [appIds.events.PRODUCTION_PLAN_MODAL_LINK_OUTPUT_INPUT]: [sourceBaseId: string, sourceOutputBuildingId: string, targetBuildingTypeId?: string, name?: string, description?: string];
        [appIds.events.PRODUCTION_PLAN_MODAL_SET_MATCH_INPUTS]: [enabled: boolean];
        [appIds.events.PRODUCTION_PLAN_MODAL_SUBMIT]: [];
    };
    effects: {
        [appIds.effects.reloadForUpdate]: string;
        [appIds.effects.savesReadImport]: SaveImportRequest;
        [appIds.effects.savesCancelImport]: undefined;
        [appIds.effects.savesTrackImport]: SaveImportTelemetry;
        [appIds.effects.downloadArchive]: PlannerArchive;
        [appIds.effects.readArchive]: string;
        [appIds.effects.setTheme]: 'light' | 'dark';
        [appIds.effects.loadGameData]: DataVersion;
    };
    subscriptions: {
        [appIds.subscriptions.APP_AVAILABLE_VERSION]: { params: []; result: string | null };
        [appIds.subscriptions.PLANNER_COMPARISON_CORE_IDS]: { params: []; result: number[] };
        [appIds.subscriptions.PLANNER_RESOURCES]: { params: []; result: PlannerResource[] };
        [appIds.subscriptions.PLANNER_RESOURCE_ITEMS]: { params: []; result: AppState['itemsList'] };
        [appIds.subscriptions.PLANNER_RESOURCE_SUMMARY]: { params: []; result: PlannerResourceSummary[] };
        [appIds.subscriptions.PLANNER_FILTERED_RESOURCE_SUMMARY]: { params: [itemId: string | null]; result: PlannerResourceSummary[] };
        [appIds.subscriptions.PLANNER_RESOURCE_PICKER]: { params: [workspaceId: string]; result: PlannerResourcePicker | null };
        [appIds.subscriptions.PLANNER_RESOURCE_PICKER_SOURCE]: { params: [workspaceId: string]; result: PlannerResourcePicker | null };
        [appIds.subscriptions.PLANNER_RESOURCE_FIT]: { params: []; result: PlannerResourceFit };
        [appIds.subscriptions.PLANNER_BUILDING_COMPARISON]: { params: []; result: PlannerBuildingComparison };
        [appIds.subscriptions.PLANNER_STATS_BUILDING_ROWS]: { params: []; result: PlannerStatsBuildingRow[] };

        [appIds.subscriptions.SAVES_BUILDING_CATALOG]: { params: []; result: AppState['savesBuildingCatalog'] };
        [appIds.subscriptions.SAVES_GAME_DATA]: { params: []; result: SaveGameData };
        [appIds.subscriptions.SAVES_IMPORT]: { params: []; result: SaveImportState };
        [appIds.subscriptions.SAVES_WORKSPACES]: { params: []; result: Record<string, SaveWorkspace> };
        [appIds.subscriptions.SAVES_WORKSPACE_ORDER]: { params: []; result: string[] };
        [appIds.subscriptions.SAVES_ACTIVE_WORKSPACE_ID]: { params: []; result: string | null };
        [appIds.subscriptions.SAVES_SELECTED_VIEW]: { params: []; result: SaveView };
        [appIds.subscriptions.SAVES_MAP_SELECTED_NODES]: { params: []; result: Record<string, number> };
        [appIds.subscriptions.SAVES_MAP_DISPLAY]: { params: []; result: MapDisplaySettings };
        [appIds.subscriptions.SAVES_MAP_BUILDING_SIZE]: { params: []; result: number };
        [appIds.subscriptions.SAVES_MAP_LAYERS]: { params: []; result: MapLayers };
        [appIds.subscriptions.SAVES_MAP_BUILDING_FILTERS]: { params: []; result: Record<string, string[]> };
        [appIds.subscriptions.SAVES_MAP_BUILDING_FILTER]: { params: [workspaceId: string]; result: string[] };
        [appIds.subscriptions.SAVES_MAP_BUILDING_TYPES]: { params: [workspaceId: string]; result: MapBuildingType[] };
        [appIds.subscriptions.SAVES_FILTERED_MAP]: { params: [workspaceId: string]; result: SaveMap | null };
        [appIds.subscriptions.SAVES_MAP_VIEWPORTS]: { params: []; result: Record<string, SaveMapViewport> };
        [appIds.subscriptions.SAVES_MAP_VIEWPORT]: { params: [workspaceId: string]; result: SaveMapViewport | null };
        [appIds.subscriptions.SAVES_SELECTIONS]: { params: []; result: Record<string, SaveWorkspaceSelection> };
        [appIds.subscriptions.SAVES_STORAGE_ERROR]: { params: []; result: SaveStorageError };
        [appIds.subscriptions.SAVES_TABS]: { params: []; result: { id: string; name: string }[] };
        [appIds.subscriptions.SAVES_ACTIVE_WORKSPACE]: { params: []; result: SaveWorkspace | null };
        [appIds.subscriptions.SAVES_WORKSPACE_BY_ID]: { params: [workspaceId: string]; result: SaveWorkspace | null };
        [appIds.subscriptions.SAVES_OVERVIEW]: { params: [workspaceId: string]; result: SaveOverview | null };
        [appIds.subscriptions.SAVES_PERSONAL_STORAGE_SEARCH]: { params: [workspaceId: string, query: string]; result: LockerGroup[] };
        [appIds.subscriptions.SAVES_PERSONAL_STORAGE]: { params: [workspaceId: string]; result: LockerGroup[] | null };
        [appIds.subscriptions.SAVES_STORAGE_SEARCH]: { params: [workspaceId: string, query: string]; result: SaveStorageGroup[] };
        [appIds.subscriptions.SAVES_STORAGE_GROUPS]: { params: [workspaceId: string]; result: SaveStorageGroup[] | null };
        [appIds.subscriptions.SAVES_FACTORY_PLANS]: { params: [workspaceId: string]; result: FactoryPlans | null };
        [appIds.subscriptions.SAVES_FACTORY_PLAN_BUILDING_ROWS]: { params: [workspaceId: string, networkId: number]; result: PlannerStatsBuildingRow[] };
        [appIds.subscriptions.SAVES_MAP]: { params: [workspaceId: string]; result: SaveMap | null };
        [appIds.subscriptions.SAVES_CORE_BY_ID]: { params: [workspaceId: string, coreId: number]; result: SaveCoreOverview | null };
        [appIds.subscriptions.SAVES_SELECTED_CORE]: { params: [workspaceId: string]; result: SaveCoreOverview | null };
        [appIds.subscriptions.PRODUCTION_PLAN_LINKABLE_OUTPUTS]: { params: [baseId: string | null, planId: string | null, itemId: string | null]; result: LinkableOutputItem[] };
        [appIds.subscriptions.PLANNER_EXTERNAL_INPUTS]: { params: []; result: Record<string, number> };
        [appIds.subscriptions.DATA_TRANSFER_PREVIEW]: { params: []; result: PlannerArchive | null };
        [appIds.subscriptions.DATA_TRANSFER_STATUS]: { params: []; result: TransferStatus | null };
        [appIds.subscriptions.APP_DATA_VERSION]: { params: []; result: DataVersion };
        [appIds.subscriptions.APP_DATA_VERSIONS]: { params: []; result: AppState['appDataVersions'] };
        [appIds.subscriptions.UI_LOCALE]: { params: []; result: AppState['uiLocale'] };
        [appIds.subscriptions.UI_THEME]: { params: []; result: AppState['uiTheme'] };
        [appIds.subscriptions.UI_GAME_DATA_LOAD_PENDING]: { params: []; result: boolean };
        [appIds.subscriptions.UI_ACTIVE_TAB]: { params: []; result: TabType };
        [appIds.subscriptions.UI_CONFIRMATION_DIALOG]: { params: []; result: AppState['uiConfirmationDialog'] };
        [appIds.subscriptions.ITEMS_CODEX_SELECTED_CATEGORY]: { params: []; result: string };
        [appIds.subscriptions.ITEMS_CODEX_SELECTED_BUILDING]: { params: []; result: string };
        [appIds.subscriptions.ITEMS_CODEX_SEARCH_TERM]: { params: []; result: string };
        [appIds.subscriptions.ITEMS_CODEX_FILTERED_LIST]: { params: []; result: AppState['itemsList'] };
        [appIds.subscriptions.ITEMS_CODEX_TABLE_ROWS]: { params: []; result: ItemTableData[] };
        [appIds.subscriptions.ITEMS_LIST]: { params: []; result: AppState['itemsList'] };
        [appIds.subscriptions.ITEMS_BY_ID_MAP]: { params: []; result: AppState['itemsById'] };
        [appIds.subscriptions.ITEMS_SELECTED_CATEGORY]: { params: []; result: string };
        [appIds.subscriptions.ITEMS_SELECTED_BUILDING]: { params: []; result: string };
        [appIds.subscriptions.ITEMS_SEARCH_TERM]: { params: []; result: string };
        [appIds.subscriptions.ITEMS_CATEGORIES]: { params: []; result: string[] };
        [appIds.subscriptions.BUILDINGS_LIST]: { params: []; result: AppState['buildingsList'] };
        [appIds.subscriptions.CORPORATIONS_LIST]: { params: []; result: AppState['corporationsList'] };
        [appIds.subscriptions.CORPORATIONS_LIST_WITH_STATS]: { params: []; result: CorporationWithStats[] };
        [appIds.subscriptions.CORPORATIONS_STATS_SUMMARY]: { params: []; result: CorporationsStatsSummary };
        [appIds.subscriptions.BUILDINGS_BY_ID_MAP]: { params: []; result: BuildingsByIdMap };
        [appIds.subscriptions.ITEMS_AVAILABLE_PRODUCTION_BUILDINGS]: { params: []; result: string[] };
        [appIds.subscriptions.ITEMS_FILTERED_LIST]: { params: []; result: AppState['itemsList'] };
        [appIds.subscriptions.ITEMS_TABLE_ROWS]: { params: []; result: ItemTableData[] };
        [appIds.subscriptions.ITEMS_HELPER_LOOKUPS]: { params: []; result: ItemsHelperLookups };
        [appIds.subscriptions.ITEMS_AVAILABLE_ITEMS_BY_BUILDING_ID]: { params: [buildingId: string]; result: AppState['itemsList'] };
        [appIds.subscriptions.ITEMS_RECIPES_BY_INPUT_ITEM_ID]: { params: [itemId: string]; result: ItemRecipe[] };
        [appIds.subscriptions.ITEMS_RECIPES_BY_OUTPUT_ITEM_ID]: { params: [itemId: string]; result: ItemRecipe[] };
        [appIds.subscriptions.BUILDINGS_SORTED_PRODUCTION_LIST]: { params: []; result: Building[] };
        [appIds.subscriptions.PLANNER_MULTI_RECIPE_SELECTIONS]: { params: []; result: Record<string, string> };
        [appIds.subscriptions.PLANNER_SINGLE_RECIPE_SELECTIONS]: { params: []; result: Record<string, string> };
        [appIds.subscriptions.PLANNER_GROUP_BY_STAGE]: { params: []; result: boolean };
        [appIds.subscriptions.PLANNER_FLOW_DIRECTION]: { params: []; result: PlannerTab['flowDirection'] };
        [appIds.subscriptions.PLANNER_TABS]: { params: []; result: PlannerTab[] };
        [appIds.subscriptions.PLANNER_ACTIVE_TAB]: { params: []; result: PlannerTab | null };
        [appIds.subscriptions.PLANNER_ACTIVE_TAB_ID]: { params: []; result: string | null };
        [appIds.subscriptions.PLANNER_TAB_CREATION]: { params: []; result: AppState['plannerTabCreation'] };
        [appIds.subscriptions.PLANNER_PINNED_NODES]: { params: []; result: Record<string, string> };
        [appIds.subscriptions.PLANNER_ACTIVE_PINNED_NODE]: { params: []; result: string | null };
        [appIds.subscriptions.PLANNER_VIEWPORTS]: { params: []; result: Record<string, PlannerViewport> };
        [appIds.subscriptions.PLANNER_ACTIVE_VIEWPORT]: { params: []; result: PlannerViewport | null };
        [appIds.subscriptions.PLANNER_ACTIVE_VIEW]: { params: []; result: PlannerView };
        [appIds.subscriptions.PLANNER_MODE]: { params: []; result: PlannerTab['mode'] };
        [appIds.subscriptions.PLANNER_MULTI_TARGETS]: { params: []; result: PlannerTab['multiTargets'] };
        [appIds.subscriptions.PLANNER_MULTI_TARGET_WARNING]: { params: []; result: UiText | null };
        [appIds.subscriptions.PLANNER_TARGET_WARNING]: { params: []; result: UiText | null };
        [appIds.subscriptions.PLANNER_ACTIVE_TARGET_IDS]: { params: []; result: string[] };
        [appIds.subscriptions.PLANNER_SELECTED_ITEM_ID]: { params: []; result: PlannerTab['selectedItemId'] };
        [appIds.subscriptions.PLANNER_SELECTED_CORPORATION_LEVEL]: { params: []; result: PlannerTab['selectedCorporationLevel'] };
        [appIds.subscriptions.PLANNER_RECIPE_SELECTIONS]: { params: []; result: PlannerTab['recipeSelections'] };
        [appIds.subscriptions.PINNED_RECIPE_SELECTIONS]: { params: []; result: AppState['pinnedRecipeSelections'] };
        [appIds.subscriptions.RECIPE_ALTERNATIVE_PRESETS]: { params: []; result: AppState['recipeAlternativePresets'] };
        [appIds.subscriptions.PLANNER_RECIPE_PRESET_STATE]: { params: []; result: RecipePresetState };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_RECIPE_PRESET_STATE]: { params: []; result: RecipePresetState };
        [appIds.subscriptions.PLANNER_TARGET_AMOUNT]: { params: []; result: number };
        [appIds.subscriptions.PLANNER_AVAILABLE_CORPORATION_LEVELS]: { params: []; result: CorporationLevelInfo[] };
        [appIds.subscriptions.PLANNER_PRODUCTION_FLOW]: { params: []; result: PlannerProductionFlowResult };
        [appIds.subscriptions.PLANNER_RECIPE_OPTIONS]: { params: []; result: PlannerRecipeOptionsItem[] };
        [appIds.subscriptions.PLANNER_FLOW_GRAPH]: { params: []; result: PlannerFlowGraphResult };
        [appIds.subscriptions.PLANNER_STATS_SUMMARY]: { params: []; result: PlannerStatsSummary };
        [appIds.subscriptions.PLANNER_STATS_DETAILED]: { params: []; result: PlannerDetailedStats };
        [appIds.subscriptions.PLANNER_SELECTABLE_ITEMS]: { params: []; result: AppState['itemsList'] };
        [appIds.subscriptions.BASES_LIST]: { params: []; result: AppState['basesList'] };
        [appIds.subscriptions.BASES_CONNECTION_OUTPUTS]: { params: [baseId: string | null, inputBuildingTypeId: string | null]; result: LinkableOutputItem[] };
        [appIds.subscriptions.BASES_CONNECTION_INPUTS]: { params: [baseId: string | null, outputId: string | null, outputBuildingTypeId: string | null]; result: LinkableInputItem[] };
        [appIds.subscriptions.BASES_CONNECTION_BUILDING]: { params: [baseId: string | null, buildingId: string | null]; result: ConnectionReference | null };
        [appIds.subscriptions.BASES_CARD_COLLAPSED_SECTIONS]: { params: []; result: AppState['basesCardCollapsedSections'] };
        [appIds.subscriptions.BASES_SELECTED_BASE_ID]: { params: []; result: AppState['basesSelectedBaseId'] };
        [appIds.subscriptions.BASES_SELECTED_DETAIL_TAB]: { params: []; result: AppState['basesSelectedDetailTab'] };
        [appIds.subscriptions.BASES_MODE]: { params: []; result: AppState['basesMode'] };
        [appIds.subscriptions.BASES_DETAILS_EXPANDED]: { params: []; result: boolean };
        [appIds.subscriptions.BASES_BY_ID_MAP]: { params: []; result: Record<string, AppState['basesList'][number]> };
        [appIds.subscriptions.BASES_SELECTED_BASE]: { params: []; result: AppState['basesList'][number] | null };
        [appIds.subscriptions.BASES_BASE_BY_ID]: { params: [baseId: string]; result: AppState['basesList'][number] | null };
        [appIds.subscriptions.BASES_CARD_COLLAPSED_SECTIONS_BY_BASE_ID]: { params: [baseId: string]; result: Record<BaseCardSectionKey, boolean> };
        [appIds.subscriptions.BASES_SELECTED_BASE_DETAIL_STATS]: { params: []; result: BaseDetailStats | null };
        [appIds.subscriptions.BASES_CORE_LEVELS]: { params: []; result: { level: number; heatCapacity: number }[] };
        [appIds.subscriptions.BASES_DETAIL_STATS_BY_BASE_ID]: { params: [baseId: string]; result: BaseDetailStats | null };
        [appIds.subscriptions.BASES_LOGISTICS_VIEW_MODEL_BY_BASE_ID]: { params: [baseId: string]; result: BaseLogisticsViewModel | null };
        [appIds.subscriptions.BASES_LOGISTICS_VIEW_MODELS]: { params: []; result: BaseLogisticsViewModel[] };
        [appIds.subscriptions.BASES_ALL_DETAIL_STATS]: { params: []; result: Record<string, BaseDetailStats> };
        [appIds.subscriptions.BASES_INPUT_ITEMS_BY_BASE_ID]: { params: [baseId: string]; result: BaseInputItem[] };
        [appIds.subscriptions.BASES_OUTPUT_ITEMS_BY_BASE_ID]: { params: [baseId: string]; result: BaseOutputItem[] };
        [appIds.subscriptions.BASES_DEFENSE_BUILDINGS_BY_BASE_ID]: { params: [baseId: string]; result: BaseDefenseBuilding[] };
        [appIds.subscriptions.BASES_BUILDING_SECTION_BUILDINGS]: { params: [baseId: string, sectionType: BuildingSectionType]; result: BuildingSectionBuilding[] };
        [appIds.subscriptions.BASES_BUILDING_SECTION_STATS]: { params: [baseId: string, sectionType: string]; result: BuildingSectionStats };
        [appIds.subscriptions.BASES_AVAILABLE_BUILDINGS_FOR_SECTION]: { params: [sectionType: BuildingSectionType]; result: Building[] };
        [appIds.subscriptions.BASES_STATS_SUMMARY]: { params: []; result: MyBasesStats };
        [appIds.subscriptions.BASES_OVERVIEW_PLAN_ROWS]: { params: []; result: PlanSummaryRow[] };
        [appIds.subscriptions.BASES_OVERVIEW_MATERIAL_BALANCE_ROWS]: { params: []; result: MaterialBalanceRow[] };
        [appIds.subscriptions.BASES_OVERVIEW_BUILDING_COVERAGE_ROWS]: { params: []; result: BuildingCoverageRow[] };
        [appIds.subscriptions.BASES_PRODUCTION_TABLE]: { params: []; result: BaseProductionTable };
        [appIds.subscriptions.ENERGY_GROUPS_LIST]: { params: []; result: AppState['energyGroups'] };
        [appIds.subscriptions.ENERGY_GROUPS_BY_ID_MAP]: { params: []; result: Record<string, AppState['energyGroups'][number]> };
        [appIds.subscriptions.PRODUCTION_PLAN_SECTION_IDS]: { params: []; result: string[] };
        [appIds.subscriptions.PRODUCTION_PLAN_SECTION_ENTITY_BY_ID]: { params: [baseId: string, sectionId: string]; result: Production | null };
        [appIds.subscriptions.PRODUCTION_PLAN_SECTION_ITEM_NAME_BY_ITEM_ID]: { params: [itemId: string]; result: string };
        [appIds.subscriptions.PRODUCTION_PLAN_SECTION_FLOW_BY_ID]: { params: [baseId: string, sectionId: string]; result: ProductionFlowResult };
        [appIds.subscriptions.PRODUCTION_PLAN_SECTION_STATS_BY_ID]: { params: [baseId: string, sectionId: string]; result: ProductionPlanSectionStats };
        [appIds.subscriptions.PRODUCTION_PLAN_SECTION_VIEW_MODEL_BY_ID]: { params: [baseId: string, sectionId: string]; result: ProductionPlanSectionViewModel | null };
        [appIds.subscriptions.PRODUCTION_PLAN_SECTION_REQUIREMENTS_STATUS_BY_ID]: { params: [baseId: string, sectionId: string]; result: ProductionPlanRequirementsStatus };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_STATE]: { params: []; result: AppState['productionPlanModalState'] };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_OPEN_STATE]: { params: []; result: { isOpen: boolean } };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_HEADER_DATA]: { params: []; result: { isEditMode: boolean } };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_FORM_VALUES]: { params: []; result: ProductionPlanModalFormValues };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_FLOW]: { params: []; result: ProductionFlowResult };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_RECIPE_OPTIONS]: { params: []; result: PlannerRecipeOptionsItem[] };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_AVAILABLE_CORPORATION_LEVELS]: { params: []; result: CorporationLevelInfo[] };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_INPUT_SELECTOR_DATA]: { params: []; result: ProductionPlanModalInputSelectorData };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_LINKABLE_OUTPUTS]: { params: []; result: LinkableOutputItem[] };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_SELECTED_ITEM_ID]: { params: []; result: string };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_RAW_MATERIAL_DEFICITS]: { params: []; result: RawMaterialDeficitWithName[] };
        [appIds.subscriptions.PRODUCTION_PLAN_MODAL_FORM_VALIDITY]: { params: []; result: boolean };
    };
}
