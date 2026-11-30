import type { UkladModule, UkladRegistrar } from '@ukladjs/core/vanilla';
import { appIds, stateKeys } from '@/app/uklad/catalog';
import type { AppContracts } from '@/app/uklad/contracts';
import { createSaveGameData } from './game-data';
import { buildSaveOverview } from './overview';
import { buildFactoryPlans, getFactoryPlanBuildingRows } from './factory-plans';
import { filterLockerGroups, groupPersonalStorage } from './personal-storage';
import { filterStorageCards } from './filter-storage-cards';
import { groupStorageInventory } from './storage-inventory';
import { buildSaveMap } from './map';
import { filterSaveMap, mapBuildingTypes } from './map-filter';
import { getActiveSaveWorkspace, workspaceIds } from './workspace';

export const registerSavesSubscriptions: UkladModule<UkladRegistrar<AppContracts>> = registrar => {
    registrar.regRootSub(appIds.subscriptions.SAVES_BUILDING_CATALOG, stateKeys.savesBuildingCatalog);
    registrar.regSub(appIds.subscriptions.SAVES_GAME_DATA,
        () => [[appIds.subscriptions.BUILDINGS_LIST], [appIds.subscriptions.ITEMS_LIST], [appIds.subscriptions.SAVES_BUILDING_CATALOG]],
        ([buildings, items, metadata]) => createSaveGameData(buildings, items, metadata));
    registrar.regRootSub(appIds.subscriptions.SAVES_IMPORT, stateKeys.savesImport);
    registrar.regRootSub(appIds.subscriptions.SAVES_WORKSPACES, stateKeys.savesWorkspaces);
    registrar.regRootSub(appIds.subscriptions.SAVES_WORKSPACE_ORDER, stateKeys.savesWorkspaceOrder);
    registrar.regRootSub(appIds.subscriptions.SAVES_ACTIVE_WORKSPACE_ID, stateKeys.savesActiveWorkspaceId);
    registrar.regRootSub(appIds.subscriptions.SAVES_SELECTIONS, stateKeys.savesSelections);
    registrar.regRootSub(appIds.subscriptions.SAVES_SELECTED_VIEW, stateKeys.savesSelectedView);
    registrar.regRootSub(appIds.subscriptions.SAVES_MAP_SELECTED_NODES, stateKeys.savesMapSelectedNodes);
    registrar.regRootSub(appIds.subscriptions.SAVES_MAP_DISPLAY, stateKeys.savesMapDisplay);
    registrar.regSub(appIds.subscriptions.SAVES_MAP_BUILDING_SIZE,
        () => [[appIds.subscriptions.SAVES_MAP_DISPLAY]],
        ([display]) => display.buildingSize);
    registrar.regRootSub(appIds.subscriptions.SAVES_MAP_LAYERS, stateKeys.savesMapLayers);
    registrar.regRootSub(appIds.subscriptions.SAVES_MAP_BUILDING_FILTERS, stateKeys.savesMapBuildingFilters);
    registrar.regSub(appIds.subscriptions.SAVES_MAP_BUILDING_FILTER,
        id => [[appIds.subscriptions.SAVES_MAP_BUILDING_FILTERS], [appIds.subscriptions.SAVES_MAP_BUILDING_TYPES, id]],
        ([filters, types], id) => filters[id] ?? types.map(type => type.id));
    registrar.regRootSub(appIds.subscriptions.SAVES_MAP_VIEWPORTS, stateKeys.savesMapViewports);
    registrar.regSub(appIds.subscriptions.SAVES_MAP_VIEWPORT,
        () => [[appIds.subscriptions.SAVES_MAP_VIEWPORTS]],
        ([viewports], id) => viewports[id] ?? null);
    registrar.regRootSub(appIds.subscriptions.SAVES_STORAGE_ERROR, stateKeys.savesStorageError);
    registrar.regSub(appIds.subscriptions.SAVES_TABS,
        () => [[appIds.subscriptions.SAVES_WORKSPACES], [appIds.subscriptions.SAVES_WORKSPACE_ORDER]],
        ([workspaces, order]) => workspaceIds(workspaces, order).map(id => ({ id, name: workspaces[id].name })));
    registrar.regSub(appIds.subscriptions.SAVES_WORKSPACE_BY_ID,
        () => [[appIds.subscriptions.SAVES_WORKSPACES]],
        ([workspaces], id) => Object.hasOwn(workspaces, id) ? workspaces[id] : null);
    registrar.regSub(appIds.subscriptions.SAVES_ACTIVE_WORKSPACE,
        () => [[appIds.subscriptions.SAVES_WORKSPACES], [appIds.subscriptions.SAVES_ACTIVE_WORKSPACE_ID], [appIds.subscriptions.SAVES_WORKSPACE_ORDER]],
        ([workspaces, id, order]) => getActiveSaveWorkspace({ savesWorkspaces: workspaces, savesActiveWorkspaceId: id, savesWorkspaceOrder: order }));
    registrar.regSub(appIds.subscriptions.SAVES_OVERVIEW,
        id => [[appIds.subscriptions.SAVES_WORKSPACE_BY_ID, id], [appIds.subscriptions.SAVES_GAME_DATA]],
        ([workspace, data]) => workspace ? buildSaveOverview(workspace, data) : null);
    registrar.regSub(appIds.subscriptions.SAVES_PERSONAL_STORAGE,
        id => [[appIds.subscriptions.SAVES_OVERVIEW, id], [appIds.subscriptions.SAVES_GAME_DATA]],
        ([overview, data]) => overview ? groupPersonalStorage(overview, data) : []);
    registrar.regSub(appIds.subscriptions.SAVES_PERSONAL_STORAGE_SEARCH,
        id => [[appIds.subscriptions.SAVES_PERSONAL_STORAGE, id]],
        ([groups], _id, query) => filterLockerGroups(groups ?? [], query));
    registrar.regSub(appIds.subscriptions.SAVES_STORAGE_GROUPS,
        id => [[appIds.subscriptions.SAVES_OVERVIEW, id], [appIds.subscriptions.SAVES_GAME_DATA]],
        ([overview, data]) => overview ? groupStorageInventory(overview, data) : []);
    registrar.regSub(appIds.subscriptions.SAVES_STORAGE_SEARCH,
        id => [[appIds.subscriptions.SAVES_STORAGE_GROUPS, id]],
        ([groups], _id, query) => filterStorageCards(groups ?? [], query));
    registrar.regSub(appIds.subscriptions.SAVES_FACTORY_PLANS,
        id => [[appIds.subscriptions.SAVES_OVERVIEW, id], [appIds.subscriptions.SAVES_GAME_DATA],
            [appIds.subscriptions.APP_DATA_VERSION], [appIds.subscriptions.UI_GAME_DATA_LOAD_PENDING]],
        ([overview, data, version, loading]) => !loading && overview && overview.workspace.snapshot.gameData.version === version
            && overview.workspace.snapshot.gameData.revision === data.metadata?.revision ? buildFactoryPlans(overview, data) : null);
    registrar.regSub(appIds.subscriptions.SAVES_FACTORY_PLAN_BUILDING_ROWS,
        id => [[appIds.subscriptions.SAVES_FACTORY_PLANS, id], [appIds.subscriptions.SAVES_OVERVIEW, id], [appIds.subscriptions.SAVES_GAME_DATA]],
        ([report, overview, data], _id, networkId) => {
            const plan = report?.plans.find(plan => plan.networkId === networkId);
            return plan && overview ? getFactoryPlanBuildingRows(plan, overview, data) : [];
        });
    registrar.regSub(appIds.subscriptions.SAVES_MAP,
        id => [[appIds.subscriptions.SAVES_OVERVIEW, id], [appIds.subscriptions.SAVES_GAME_DATA], [appIds.subscriptions.SAVES_MAP_BUILDING_SIZE]],
        ([overview, data, buildingSize]) => overview ? buildSaveMap(overview, data, buildingSize) : null);
    registrar.regSub(appIds.subscriptions.SAVES_MAP_BUILDING_TYPES,
        id => [[appIds.subscriptions.SAVES_MAP, id]],
        ([map]) => map ? mapBuildingTypes(map) : []);
    registrar.regSub(appIds.subscriptions.SAVES_FILTERED_MAP,
        id => [[appIds.subscriptions.SAVES_MAP, id], [appIds.subscriptions.SAVES_MAP_BUILDING_FILTER, id]],
        ([map, selected]) => map ? filterSaveMap(map, selected) : null);
    registrar.regSub(appIds.subscriptions.SAVES_CORE_BY_ID,
        id => [[appIds.subscriptions.SAVES_OVERVIEW, id]],
        ([overview], _id, coreId) => overview?.cores.find(coreOverview => coreOverview.core.id === coreId) ?? null);
    registrar.regSub(appIds.subscriptions.SAVES_SELECTED_CORE,
        id => [[appIds.subscriptions.SAVES_OVERVIEW, id], [appIds.subscriptions.SAVES_SELECTIONS]],
        ([overview, selections], id) => overview?.cores.find(coreOverview => coreOverview.core.id === selections[id]?.coreId) ?? null);
};
