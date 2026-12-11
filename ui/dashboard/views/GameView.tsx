import type { Dispatch, SetStateAction } from 'react';
import type { Finance } from '@/game/finance';
import type { FacilityCollection } from '@/game/facilities/facilityCollection';
import type { FacilityUpgradeKind } from '@/game/facilities/facilityUpgrades';
import type { Inventory } from '@/game/inventory';
import type { ResourceFlowLedger } from '@/game/inventory';
import type { Market, MarketAutomation } from '@/game/market';
import type { ResourceType } from '@/game/resources/resourceTypes';
import type { Recipe } from '@/game/recipes/recipeTypes';
import type { ResearchLedger, ResearchProjectId } from '@/game/research';
import type { ResearchAvailability, SalesOrderAcquisitionStatus } from '@/game/core/stores';
import type { SalesCustomerType, SalesOrders } from '@/game/sales';
import type { TutorialProductionPresentation } from '@/game/tutorial';
import { CompanyView } from './CompanyView';
import { FinanceView } from './FinanceView';
import { InventoryView } from './InventoryView';
import { ProductionView } from './FacilityView';
import { SalesView } from './SalesView';

export type GameViewId = 'company' | 'inventory' | 'market' | 'production' | 'research' | 'sales' | 'finance';

export function GameViewContent({
  activeTab,
  companyStartedAtGameTimeMs,
  companyPrestige,
  currentGameTimeMs,
  companyName,
  customerPipelineProgress,
  facilities,
  finance,
  onFirstFacilityRecipeSelected,
  onOpenCustomer,
  onOpenCustomerType,
  initialSelectedOrderId,
  onSelectedOrderChange,
  onNavigate,
  onWorkspaceChange,
  fulfillSalesOrder,
  inventory,
  resourceFlow,
  market,
  maximumOpenOrders,
  onlyInStock,
  showActiveRecipeInputs,
  buyMarketResource,
  collapsedFacilities,
  sellMarketResource,
  setMarketAutomation,
  setCollapsedFacilities,
  setOnlyInStock,
  setShowActiveRecipeInputs,
  openConstructionYard,
  onBuildFacilityLayout,
  onCompanyOverviewLayout,
  onFirstFacilityFocusLayout,
  onScrollBeginDrag,
  rejectSalesOrder,
  research,
  getResearchAvailability,
  requestFacilityDestruction,
  salesOrderAcquisition,
  salesOrders,
  setFacilityProductionCycle,
  setFacilityOptionalInputEnabled,
  setFacilityProductionActive,
  setFacilityAutoRepair,
  repairFacility,
  startResearch,
  tutorial,
  upgradeFacility,
}: {
  activeTab: Exclude<GameViewId, 'research'>;
  companyStartedAtGameTimeMs: number;
  companyPrestige: number;
  currentGameTimeMs: number;
  companyName: string;
  customerPipelineProgress: number;
  facilities: FacilityCollection;
  finance: Finance;
  onFirstFacilityRecipeSelected?: (recipeName: Recipe['name']) => void;
  onOpenCustomer: (customerId: string) => void;
  onOpenCustomerType: (customerType: SalesCustomerType) => void;
  initialSelectedOrderId?: string | null;
  onSelectedOrderChange?: (id: string | null) => void;
  onNavigate?: (screen: 'production' | 'inventory' | 'sales' | 'research' | 'finance') => void;
  onWorkspaceChange?: () => void;
  fulfillSalesOrder: (orderId: string) => boolean;
  inventory: Inventory;
  resourceFlow: ResourceFlowLedger;
  market: Market;
  maximumOpenOrders: number;
  onlyInStock: boolean;
  showActiveRecipeInputs: boolean;
  buyMarketResource: (resourceType: ResourceType, amount: number) => boolean;
  collapsedFacilities: Record<string, boolean>;
  sellMarketResource: (resourceType: ResourceType, amount: number) => boolean;
  setMarketAutomation: (resourceType: ResourceType, updates: Partial<MarketAutomation>) => boolean;
  setCollapsedFacilities: Dispatch<SetStateAction<Record<string, boolean>>>;
  setOnlyInStock: (value: boolean) => void;
  setShowActiveRecipeInputs: (value: boolean) => void;
  openConstructionYard: () => void;
  onBuildFacilityLayout?: (layout: { height: number; width: number; x: number; y: number }) => void;
  onCompanyOverviewLayout?: (layout: { height: number; width: number; x: number; y: number }) => void;
  onFirstFacilityFocusLayout?: (layout: { height: number; width: number; x: number; y: number }) => void;
  onScrollBeginDrag?: () => void;
  rejectSalesOrder: (orderId: string) => boolean;
  research: ResearchLedger;
  getResearchAvailability: (projectId: ResearchProjectId) => ResearchAvailability;
  requestFacilityDestruction: (facilityId: string) => void;
  salesOrderAcquisition: SalesOrderAcquisitionStatus;
  salesOrders: SalesOrders;
  setFacilityProductionCycle: (facilityId: string, recipeNames: readonly Recipe['name'][]) => boolean;
  setFacilityOptionalInputEnabled: (facilityId: string, recipeName: Recipe['name'], resourceType: ResourceType, enabled: boolean) => boolean;
  setFacilityProductionActive: (facilityId: string, active: boolean) => boolean;
  setFacilityAutoRepair: (facilityId: string, enabled: boolean, threshold: number, target: number) => boolean;
  repairFacility: (facilityId: string, targetCondition?: number) => boolean;
  startResearch: (projectId: ResearchProjectId) => boolean;
  tutorial: TutorialProductionPresentation;
  upgradeFacility: (facilityId: string, upgradeKind: FacilityUpgradeKind) => boolean;
}) {
  switch (activeTab) {
    case 'company': return <CompanyView companyName={companyName} facilities={facilities} finance={finance} inventory={inventory} salesOrders={salesOrders} activeResearchCount={research.getActiveProjects().length} onCompanyOverviewLayout={onCompanyOverviewLayout} onNavigate={onNavigate} />;
    case 'inventory':
    case 'market': return <InventoryView buyMarketResource={buyMarketResource} currentGameTimeMs={currentGameTimeMs} facilities={facilities} finance={finance} inventory={inventory} isTutorial={tutorial.tutorialStageKind === 'inventory' || tutorial.tutorialStageKind === 'inventory-resource'} isTutorialResourceStep={tutorial.tutorialStageKind === 'inventory-resource'} market={market} onWorkspaceChange={onWorkspaceChange} onlyInStock={onlyInStock} resourceFlow={resourceFlow} showActiveRecipeInputs={showActiveRecipeInputs} sellMarketResource={sellMarketResource} setMarketAutomation={setMarketAutomation} setOnlyInStock={setOnlyInStock} setShowActiveRecipeInputs={setShowActiveRecipeInputs} tutorialResource={tutorial.inventoryResource} />;
    case 'production': return <ProductionView collapsedFacilities={collapsedFacilities} tutorial={tutorial} onBuildFacilityLayout={onBuildFacilityLayout} onFirstFacilityFocusLayout={onFirstFacilityFocusLayout} onFirstFacilityRecipeSelected={onFirstFacilityRecipeSelected} onScrollBeginDrag={onScrollBeginDrag} openConstructionYard={openConstructionYard} requestFacilityDestruction={requestFacilityDestruction} setCollapsedFacilities={setCollapsedFacilities} />;
    case 'sales': return <SalesView initialSelectedOrderId={initialSelectedOrderId} onSelectedOrderChange={onSelectedOrderChange} onWorkspaceChange={onWorkspaceChange} companyPrestige={companyPrestige} customerPipelineProgress={customerPipelineProgress} currentGameTimeMs={currentGameTimeMs} economyPhase={finance.getEconomyPhase()} fulfillSalesOrder={fulfillSalesOrder} getResearchAvailability={getResearchAvailability} inventory={inventory} market={market} maximumOpenOrders={maximumOpenOrders} onOpenCustomer={onOpenCustomer} onOpenCustomerType={onOpenCustomerType} rejectSalesOrder={rejectSalesOrder} research={research} salesOrderAcquisition={salesOrderAcquisition} salesOrders={salesOrders} startResearch={startResearch} />;
    case 'finance': return <FinanceView onWorkspaceChange={onWorkspaceChange} companyStartedAtGameTimeMs={companyStartedAtGameTimeMs} currentGameTimeMs={currentGameTimeMs} facilities={facilities} finance={finance} inventory={inventory} market={market} research={research} />;
  }
}

