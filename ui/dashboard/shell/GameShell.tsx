import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Image, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Avatar, IconButton, Portal, Text } from 'react-native-paper';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_ICONS, ECONOMY_PHASE_ICONS } from '@/icons';
import {
  calculateCompanyPrestigeSummary,
  FacilityType,
  getFacilityDefaultSize,
  getMaximumOpenSalesOrders,
  getNextTutorialStage,
  getPreviousTutorialStage,
  getTutorialProductionPresentation,
  getTutorialStagePresentation,
  recoverTutorialStage,
  type TutorialStage,
  useCompanySessionStore,
} from '@/game';
import { colors } from '@/theme';
import { ActiveProcessesOverlay, AdminDashboard, AchievementsView, ConstructionConfirmationTutorialDialog, ConstructionTutorialDialog, FacilityChoiceTutorialDialog, FirstFacilityTutorialDialog, GameViewContent, FacilityConstructionDialog, BuildFacilityTutorialDialog, IndustriPediaView, isDevAdminSurfaceAvailable, LeaderboardScreen, PrestigeDialog, ProfileScreen, ResearchView, SettingsScreen, styles, ProductionTutorialDialog, TutorialGuideDialog, LoginView, type GameViewId, type IndustriPediaSection } from '@/ui';
import { InventoryTutorialDialog } from '@/ui/dashboard/components/dialog/TutorialDialog';
import { formatCurrency, formatElapsedTime, formatNumber } from '@/utils';
import { TooltipMaterialIcon } from '@/ui/dashboard/components/Tooltip';
import { useDashboardGameState } from '@/ui/dashboard/hooks/useDashboardGameState';
import type { Recipe } from '@/game/recipes';
import { getRecipe } from '@/game/recipes';
import type { SalesCustomerType } from '@/game/sales';
import { getWorkspace, HubBack, MoreHub, TutorialNavigationItem, WorkspaceDock, WorkspaceSections, type ShellScreen } from './ShellNavigation';
import { useShellNavigation } from './useShellNavigation';

type PendingConstruction = { facilityType: FacilityType; sizeHectares: number };

const tabs: Array<{ key: GameViewId; label: string; symbol: string; icon?: string }> = [
  { key: 'company', label: 'Company', symbol: '', icon: 'view-dashboard-outline' },
  { key: 'inventory', label: 'Inventory', symbol: '', icon: 'package-variant-closed' },
  { key: 'production', label: 'Facility', symbol: '', icon: 'factory' },
  { key: 'finance', label: 'Finance', symbol: '', icon: 'chart-box-outline' },
];

const SIMULUCIUS_TUTORIAL_BUTTON = require('../../../assets/simulucius/frontremovebg.png');

export default function HomeScreen() {
  const activeCompany = useCompanySessionStore((state) => state.activeCompany);
  return activeCompany ? <GameShell key={activeCompany.id} companyName={activeCompany.displayName} /> : <LoginView />;
}

function GameShell({ companyName }: { companyName: string }) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isCompactHeader = width <= 420;
  const lastProductionView = useRef<ShellScreen>('production');
  const lastTradeView = useRef<ShellScreen>('inventory');
  const { activeView, goBack, navigate, reset, setActiveView } = useShellNavigation((screen) => {
    if (screen === 'production' || screen === 'research') lastProductionView.current = screen;
    if (screen === 'inventory' || screen === 'market' || screen === 'sales' || screen === 'finance') lastTradeView.current = screen;
  });
  const contentScrollRef = useRef<ScrollView>(null);
  const scrollContentToTop = useCallback(() => contentScrollRef.current?.scrollTo({ y: 0, animated: false }), []);
  const [collapsedFacilities, setCollapsedFacilities] = useState<Record<string, boolean>>({});
  const [pediaInitialSection, setPediaInitialSection] = useState<IndustriPediaSection | undefined>(undefined);
  const [pediaInitialCustomerId, setPediaInitialCustomerId] = useState<string | null>(null);
  const [selectedSalesOrderId, setSelectedSalesOrderId] = useState<string | null>(null);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [showActiveRecipeInputs, setShowActiveRecipeInputs] = useState(false);
  const [isConstructionYardOpen, setIsConstructionYardOpen] = useState(false);
  const [isPrestigeOpen, setIsPrestigeOpen] = useState(false);
  const [tutorialStage, setTutorialStage] = useState<TutorialStage | null>(null);
  const [lastTutorialStage, setLastTutorialStage] = useState<TutorialStage>({ kind: 'welcome-company' });
  const [hasStartedProductionTutorial, setHasStartedProductionTutorial] = useState(false);
  const [firstBuiltFacilityType, setFirstBuiltFacilityType] = useState<FacilityType | null>(null);
  const [firstFacilityTutorialRecipeName, setFirstFacilityTutorialRecipeName] = useState<Recipe['name'] | null>(null);
  const [firstFacilityRecipeFocusActive, setFirstFacilityRecipeFocusActive] = useState(true);
  const [firstFacilityFocusLayout, setFirstFacilityFocusLayout] = useState<{ height: number; width: number; x: number; y: number } | null>(null);
  const [buildFacilityButtonLayout, setBuildFacilityButtonLayout] = useState<{ height: number; width: number; x: number; y: number } | null>(null);
  const [companyOverviewLayout, setCompanyOverviewLayout] = useState<{ height: number; width: number; x: number; y: number } | null>(null);
  const [facilityTabLayout, setFacilityTabLayout] = useState<{ height: number; width: number; x: number; y: number } | null>(null);
  const facilityTabRef = useRef<View>(null);
  const [pendingConstruction, setPendingConstruction] = useState<PendingConstruction | null>(null);
  const [pendingDestruction, setPendingDestruction] = useState<string | null>(null);
  const { achievements, addAdminFunds, advanceGameTime, advanceRealtime, buildFacility, buyMarketResource, buyMissingConstructionInputs, cancelResearch, companyStartedAtGameTimeMs, createSalesOrderRequest, customerPipelineProgress, facilities, facilityMaintenance, fastForwardOneMinute, finance, fulfillSalesOrder, getResearchAvailability, getSalesOrderAcquisitionStatus, inventory, lastProcessedAtMs, market, prestige, rejectSalesOrder, repairFacility, research, resourceFlow, salesOrders, sellFacility, sellMarketResource, setAdminBalance, setFacilityAutoRepair, setFacilityOptionalInputEnabled, setFacilityProductionActive, setFacilityProductionCycle, setInventoryAmount, setMarketAutomation, startResearch, upgradeFacility } = useDashboardGameState();
  const playerName = useCompanySessionStore((state) => state.selectedProfile?.displayName ?? 'Local player');
  const tutorial = useCompanySessionStore((state) => state.tutorial);
  const deleteActiveCompany = useCompanySessionStore((state) => state.deleteActiveCompany);
  const clearAllLocalData = useCompanySessionStore((state) => state.clearAllLocalData);
  const logout = useCompanySessionStore((state) => state.logout);
  const completeWelcomeTutorial = useCompanySessionStore((state) => state.completeWelcomeTutorial);
  const reopenWelcomeTutorial = useCompanySessionStore((state) => state.reopenWelcomeTutorial);
  const isAdminDashboardAvailable = isDevAdminSurfaceAvailable();
  const prestigeSummary = calculateCompanyPrestigeSummary(prestige.getEvents(), lastProcessedAtMs);
  const elapsedForegroundTimeMs = Math.max(0, lastProcessedAtMs - companyStartedAtGameTimeMs);
  const maximumOpenOrders = getMaximumOpenSalesOrders(research.getCompletedProjectIds());
  const salesOrderAcquisition = getSalesOrderAcquisitionStatus();
  const tutorialStagePresentation = getTutorialStagePresentation(tutorialStage);
  const isTutorialOpen = tutorialStagePresentation?.flow === 'welcome';
  const tutorialStep = isTutorialOpen ? tutorialStagePresentation.progress.step : 1;
  const tutorialPresentation = useMemo(() => {
    const selectedRecipeName = firstFacilityTutorialRecipeName ?? facilities.getAll()[0]?.getView().activeRecipeName ?? null;
    return {
      ...getTutorialProductionPresentation(tutorialStage, firstFacilityTutorialRecipeName, firstFacilityRecipeFocusActive),
      inventoryResource: selectedRecipeName ? getRecipe(selectedRecipeName).outputs[0].resourceType : null,
      tutorialStageKind: tutorialStage?.kind,
    };
  }, [facilities, firstFacilityRecipeFocusActive, firstFacilityTutorialRecipeName, tutorialStage]);
  const { firstFacilityFocus: firstFacilityTutorialFocus, firstFacilityStep: firstFacilityTutorialStep, isBuildFacilityTutorial: isBuildFacilityTutorialOpen, isFirstFacilityTutorial: isFirstFacilityTutorialOpen, isProductionTutorial: isProductionTutorialOpen } = tutorialPresentation;
  const isConstructionTutorialOpen = tutorialStage?.kind === 'construction';
  const isFacilityChoiceTutorialOpen = tutorialStage?.kind === 'facility-choice';
  const isConstructionConfirmationTutorialOpen = tutorialStage?.kind === 'construction-confirmation';
  const isInventoryTutorialOpen = tutorialStagePresentation?.flow === 'inventory';
  const isInventoryTutorialMinimized = !tutorial.completedWelcome && activeView === 'inventory' && tutorialStage === null && getTutorialStagePresentation(lastTutorialStage)?.flow === 'inventory';
  const dismissTutorial = () => {
    if (tutorialStage) setLastTutorialStage(tutorialStage);
    setTutorialStage(null);
  };
  const dismissTutorialOrGameDialog = (dismissGameDialog: () => void) => {
    if (tutorialStage) dismissTutorial();
    else dismissGameDialog();
  };
  const jumpToTutorial = (tutorial: 'company' | 'facility' | 'inventory') => {
    setPendingConstruction(null);
    setIsConstructionYardOpen(false);
    setFirstFacilityFocusLayout(null);
    const nextStage: TutorialStage = tutorial === 'company'
      ? { kind: 'welcome-company' }
      : tutorial === 'facility'
        ? { kind: 'production' }
        : { kind: 'inventory' };
    setLastTutorialStage(nextStage);
    setTutorialStage(nextStage);
    setActiveView(tutorial === 'company' ? 'company' : tutorial === 'inventory' ? 'inventory' : 'production');
  };
  const advancePastConstructionConfirmation = () => {
    const firstFacility = facilities.getAll()[0];
    if (firstFacility) {
      setPendingConstruction(null);
      setIsConstructionYardOpen(false);
      setFirstBuiltFacilityType(firstFacility.getView().facilityType);
      setTutorialStage({ kind: 'first-facility' });
    } else if (pendingConstruction) {
      dismissTutorial();
    } else {
      setTutorialStage({ kind: 'build-facility' });
    }
  };
  const advancePastFacilityChoice = () => {
    const firstFacility = facilities.getAll()[0];
    if (firstFacility) {
      setFirstBuiltFacilityType(firstFacility.getView().facilityType);
      setPendingConstruction(null);
      setIsConstructionYardOpen(false);
      setTutorialStage({ kind: 'first-facility' });
    } else if (pendingConstruction) {
      setTutorialStage({ kind: 'construction-confirmation' });
    } else {
      dismissTutorial();
    }
  };
  const advanceFirstFacilityTutorial = useCallback(() => {
    if (!tutorialStage) return;
    const nextStage = getNextTutorialStage(tutorialStage);
    if (nextStage) {
      setTutorialStage(nextStage);
      if (nextStage.kind === 'inventory') setActiveView('inventory');
    } else if (tutorialStage.kind === 'inventory') void completeWelcomeTutorial();
  }, [tutorialStage]);
  const handleFirstFacilityRecipeSelected = useCallback((recipeName: Recipe['name']) => {
    setFirstFacilityFocusLayout(null);
    setFirstFacilityRecipeFocusActive(true);
    setFirstFacilityTutorialRecipeName(recipeName);
    advanceFirstFacilityTutorial();
  }, [advanceFirstFacilityTutorial]);
  const handleFacilityTutorialScroll = useCallback(() => {
    if (tutorialStage?.kind === 'first-facility-research') {
      setFirstFacilityRecipeFocusActive(false);
      setFirstFacilityFocusLayout(null);
    }
  }, [tutorialStage]);
  const retreatFirstFacilityTutorial = () => {
    const previousStage = tutorialStage ? getPreviousTutorialStage(tutorialStage) : null;
    if (previousStage) setTutorialStage(previousStage);
  };
  const reopenTutorial = () => {
    const firstFacility = facilities.getAll()[0];
    const recoveredStage = recoverTutorialStage(lastTutorialStage, Boolean(firstFacility), Boolean(pendingConstruction));
    if (firstFacility && recoveredStage.kind.startsWith('first-facility')) setFirstBuiltFacilityType(firstFacility.getView().facilityType);
    if (recoveredStage.kind.startsWith('first-facility')) {
      setPendingConstruction(null);
      setIsConstructionYardOpen(false);
    }
    setTutorialStage(recoveredStage);
    if (getTutorialStagePresentation(recoveredStage)?.flow === 'welcome') setActiveView('company');
    else {
      setActiveView(getTutorialStagePresentation(recoveredStage)?.flow === 'inventory' ? 'inventory' : 'production');
      if (recoveredStage.kind === 'construction' || recoveredStage.kind === 'facility-choice') setIsConstructionYardOpen(true);
    }
  };
  const economyPhase = finance.getEconomyPhase();
  const economyPhaseColor = economyPhase === 'crash' || economyPhase === 'recession' ? colors.error : economyPhase === 'stable' ? colors.onDark : colors.paleGreen;
  const completeActivityInstantly = (_processId: string, remainingMs: number) => {
    advanceRealtime(Date.now());
    advanceGameTime(remainingMs);
  };
  const openConstructionYard = useCallback(() => {
    const wasBuildTutorialOpen = isBuildFacilityTutorialOpen;
    if (wasBuildTutorialOpen) setTutorialStage(null);
    setIsConstructionYardOpen(true);
    if (wasBuildTutorialOpen) setTutorialStage({ kind: 'construction' });
  }, [isBuildFacilityTutorialOpen]);

  const navigateTo = useCallback((screen: ShellScreen) => {
    if (screen === 'pedia') { setPediaInitialCustomerId(null); setPediaInitialSection(undefined); }
    navigate(screen);
  }, [navigate]);
  const navigateWorkspace = useCallback((screen: 'company' | 'production' | 'inventory' | 'more') => {
    navigateTo(screen === 'production' ? lastProductionView.current : screen === 'inventory' ? lastTradeView.current : screen);
  }, [navigateTo]);

  // Keep the shell listener mounted once so an opened child workspace can handle back first.
  const handleBackRef = useRef<() => boolean>(() => false);
  handleBackRef.current = () => {
    if (pendingDestruction) { setPendingDestruction(null); return true; }
    if (pendingConstruction) { setPendingConstruction(null); return true; }
    if (isConstructionYardOpen) { setIsConstructionYardOpen(false); return true; }
    if (isPrestigeOpen) { setIsPrestigeOpen(false); return true; }
    if (tutorialStage) { dismissTutorial(); return true; }
    return goBack();
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => handleBackRef.current());
    return () => subscription.remove();
  }, []);

  const measureFacilityTab = useCallback(() => {
    facilityTabRef.current?.measureInWindow((x, y, tabWidth, tabHeight) => {
      if (tabWidth <= 0 || tabHeight <= 0) return;
      setFacilityTabLayout((previous) => previous && previous.x === x && previous.y === y && previous.width === tabWidth && previous.height === tabHeight
        ? previous
        : { x, y, width: tabWidth, height: tabHeight });
    });
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(measureFacilityTab);
    return () => cancelAnimationFrame(frame);
  }, [measureFacilityTab, tutorialStage?.kind, width, height, fontScale, insets.bottom]);

  useEffect(() => { scrollContentToTop(); }, [activeView, scrollContentToTop]);

  useEffect(() => {
      setTutorialStage(tutorial.completedWelcome ? null : { kind: 'welcome-company' });
      if (!tutorial.completedWelcome) setLastTutorialStage({ kind: 'welcome-company' });
    if (!tutorial.completedWelcome) {
      reset('company');
      setHasStartedProductionTutorial(false);
      setFirstBuiltFacilityType(facilities.getAll()[0]?.getView().facilityType ?? null);
    } else {
      setFirstBuiltFacilityType(null);
    }
  }, [tutorial.completedWelcome]);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.screen}>
        <View style={styles.header}><View style={[styles.topBar, isCompactHeader && styles.compactTopBar]}>
          <View style={[styles.balanceInline, isCompactHeader && styles.compactBalanceInline]}>
            <Pressable accessibilityLabel={isTutorialOpen && tutorialStep === 2 ? 'Tutorial highlighted company balance' : 'Open Finance'} accessibilityRole="button" onPress={() => navigateTo('finance')} style={[styles.balanceAmount, isCompactHeader && styles.compactBalanceAmount]}>
              <MaterialCommunityIcons accessibilityLabel="Balance icon" color={colors.onDark} name={APP_ICONS.currency} size={isCompactHeader ? 17 : 21} />
              <Text numberOfLines={1} style={[styles.balanceInlineValue, isCompactHeader && styles.compactBalanceInlineValue]}>{formatCurrency(finance.getBalance())}</Text>
            </Pressable>
            {tutorial.completedWelcome && <Pressable accessibilityLabel="Open company prestige" accessibilityRole="button" onPress={() => setIsPrestigeOpen(true)} style={[styles.prestigeInline, isCompactHeader && styles.compactPrestigeInline]}><MaterialCommunityIcons color={colors.onDark} name={APP_ICONS.achievements} size={isCompactHeader ? 14 : 17} /><Text numberOfLines={1} style={[styles.prestigeInlineValue, isCompactHeader && styles.compactPrestigeInlineValue]}>{formatNumber(prestigeSummary.totalPrestige, { smartDecimals: true })}</Text></Pressable>}
          </View>
          <View style={styles.headerActions}>
            {tutorial.completedWelcome && <View accessibilityLabel={`Economy: ${economyPhase}`} style={[styles.headerElapsedTime, isCompactHeader && styles.compactHeaderElapsedTime]}><TooltipMaterialIcon color={economyPhaseColor} label={`${economyPhase} economy`} name={ECONOMY_PHASE_ICONS[economyPhase]} size={isCompactHeader ? 15 : 18} /></View>}
            {tutorial.completedWelcome && <IconButton accessibilityLabel="Fast-forward one minute" icon={APP_ICONS.fastForward} iconColor={colors.onDark} onPress={fastForwardOneMinute} size={isCompactHeader ? 18 : 24} style={isCompactHeader ? styles.compactHeaderIconButton : undefined} />}
            <View accessibilityLabel={isTutorialOpen && tutorialStep === 3 ? 'Tutorial highlighted company time' : `Time ${formatElapsedTime(elapsedForegroundTimeMs)}`} style={[styles.headerElapsedTime, isCompactHeader && styles.compactHeaderElapsedTime]}><TooltipMaterialIcon color={colors.onDark} label="Elapsed game time" name={APP_ICONS.elapsedTime} size={isCompactHeader ? 15 : 17} /><Text numberOfLines={1} style={[styles.headerElapsedTimeValue, isCompactHeader && styles.compactHeaderElapsedTimeValue]}>{formatElapsedTime(elapsedForegroundTimeMs)}</Text></View>
            <Pressable accessibilityLabel="Open More" accessibilityRole="button" onPress={() => navigateTo('more')} style={[styles.profileButton, isCompactHeader && styles.compactProfileButton]}><Avatar.Text label={companyName.slice(0, 2).toUpperCase()} size={isCompactHeader ? 30 : 38} style={styles.avatar} /></Pressable>
          </View>
        </View></View>
        {tutorial.completedWelcome && <WorkspaceSections activeScreen={activeView} onNavigate={navigateTo} />}
        {activeView === 'production' ? <View style={styles.gameViewViewport}><GameViewContent initialSelectedOrderId={selectedSalesOrderId} onSelectedOrderChange={setSelectedSalesOrderId} onNavigate={tutorial.completedWelcome ? navigateTo : undefined} onWorkspaceChange={scrollContentToTop} activeTab="production" buyMarketResource={buyMarketResource} collapsedFacilities={collapsedFacilities} companyName={companyName} companyPrestige={prestigeSummary.totalPrestige} companyStartedAtGameTimeMs={companyStartedAtGameTimeMs} currentGameTimeMs={lastProcessedAtMs} customerPipelineProgress={customerPipelineProgress} facilities={facilities} finance={finance} fulfillSalesOrder={fulfillSalesOrder} getResearchAvailability={getResearchAvailability} inventory={inventory} market={market} maximumOpenOrders={maximumOpenOrders} onBuildFacilityLayout={setBuildFacilityButtonLayout} onCompanyOverviewLayout={setCompanyOverviewLayout} onFirstFacilityFocusLayout={setFirstFacilityFocusLayout} onFirstFacilityRecipeSelected={handleFirstFacilityRecipeSelected} onOpenCustomer={(customerId) => { setPediaInitialCustomerId(customerId); setPediaInitialSection('customers'); navigate('pedia'); }} onOpenCustomerType={(_customerType: SalesCustomerType) => { setPediaInitialCustomerId(null); setPediaInitialSection('customer-types'); navigate('pedia'); }} onScrollBeginDrag={handleFacilityTutorialScroll} onlyInStock={onlyInStock} openConstructionYard={openConstructionYard} rejectSalesOrder={rejectSalesOrder} repairFacility={repairFacility} requestFacilityDestruction={setPendingDestruction} research={research} resourceFlow={resourceFlow} salesOrderAcquisition={salesOrderAcquisition} salesOrders={salesOrders} sellMarketResource={sellMarketResource} setCollapsedFacilities={setCollapsedFacilities} setFacilityAutoRepair={setFacilityAutoRepair} setFacilityOptionalInputEnabled={setFacilityOptionalInputEnabled} setFacilityProductionActive={setFacilityProductionActive} setFacilityProductionCycle={setFacilityProductionCycle} setMarketAutomation={setMarketAutomation} setOnlyInStock={setOnlyInStock} setShowActiveRecipeInputs={setShowActiveRecipeInputs} showActiveRecipeInputs={showActiveRecipeInputs} startResearch={startResearch} tutorial={tutorialPresentation} upgradeFacility={upgradeFacility} /></View> : <ScrollView ref={contentScrollRef} contentContainerStyle={[styles.content, tutorialStage && styles.tutorialScrollableContent]} nestedScrollEnabled onScrollBeginDrag={handleFacilityTutorialScroll}>
          {getWorkspace(activeView) === 'more' && activeView !== 'more' && activeView !== 'pedia' && <HubBack onPress={() => { if (!goBack()) navigateTo('more'); }} />}
          {activeView === 'more' ? <MoreHub onNavigate={navigateTo} onLogout={() => { void logout(); }} showAdmin={isAdminDashboardAvailable} />
            : activeView === 'admin' && isAdminDashboardAvailable ? <AdminDashboard isTutorialEnabled={!tutorial.completedWelcome} onAddFunds={addAdminFunds} onClearAllLocalData={clearAllLocalData} onCreateSalesOrderRequest={createSalesOrderRequest} onDeleteCompany={deleteActiveCompany} onDisableTutorial={completeWelcomeTutorial} onEnableTutorial={reopenWelcomeTutorial} onSetBalance={setAdminBalance} onSetInventoryAmount={setInventoryAmount} />
            : activeView === 'achievements' ? <AchievementsView achievements={achievements} companyStartedAtGameTimeMs={companyStartedAtGameTimeMs} currentGameTimeMs={lastProcessedAtMs} facilities={facilities} facilityMaintenance={facilityMaintenance} finance={finance} prestige={prestige} resourceFlow={resourceFlow} salesOrders={salesOrders} />
                : activeView === 'profile' ? <ProfileScreen companyName={companyName} onDeleteCompany={deleteActiveCompany} onManageCompanies={logout} onReplayTutorial={reopenWelcomeTutorial} playerName={playerName} />
                : activeView === 'research' ? <ResearchView onWorkspaceChange={scrollContentToTop} facilities={facilities} finance={finance} getAvailability={getResearchAvailability} market={market} onCancel={cancelResearch} onStart={startResearch} research={research} />
                : activeView === 'settings' ? <SettingsScreen onLogout={logout} />
                  : activeView === 'leaderboard' ? <LeaderboardScreen />
                    : activeView === 'pedia' ? <IndustriPediaView onExit={goBack} onWorkspaceChange={scrollContentToTop} companyPrestige={prestigeSummary.totalPrestige} currentGameTimeMs={lastProcessedAtMs} economyPhase={economyPhase} initialCustomerId={pediaInitialCustomerId} initialSection={pediaInitialSection} market={market} salesOrders={salesOrders} />

                    : <GameViewContent initialSelectedOrderId={selectedSalesOrderId} onSelectedOrderChange={setSelectedSalesOrderId} onNavigate={tutorial.completedWelcome ? navigateTo : undefined} onWorkspaceChange={scrollContentToTop} activeTab={activeView === 'admin' ? 'company' : activeView} buyMarketResource={buyMarketResource} collapsedFacilities={collapsedFacilities} companyName={companyName} companyPrestige={prestigeSummary.totalPrestige} companyStartedAtGameTimeMs={companyStartedAtGameTimeMs} currentGameTimeMs={lastProcessedAtMs} customerPipelineProgress={customerPipelineProgress} facilities={facilities} finance={finance} fulfillSalesOrder={fulfillSalesOrder} getResearchAvailability={getResearchAvailability} inventory={inventory} market={market} maximumOpenOrders={maximumOpenOrders} onBuildFacilityLayout={setBuildFacilityButtonLayout} onCompanyOverviewLayout={setCompanyOverviewLayout} onFirstFacilityFocusLayout={setFirstFacilityFocusLayout} onFirstFacilityRecipeSelected={handleFirstFacilityRecipeSelected} onOpenCustomer={(customerId) => { setPediaInitialCustomerId(customerId); setPediaInitialSection('customers'); navigate('pedia'); }} onOpenCustomerType={(_customerType: SalesCustomerType) => { setPediaInitialCustomerId(null); setPediaInitialSection('customer-types'); navigate('pedia'); }} onScrollBeginDrag={handleFacilityTutorialScroll} onlyInStock={onlyInStock} openConstructionYard={openConstructionYard} rejectSalesOrder={rejectSalesOrder} repairFacility={repairFacility} requestFacilityDestruction={setPendingDestruction} research={research} resourceFlow={resourceFlow} salesOrderAcquisition={salesOrderAcquisition} salesOrders={salesOrders} sellMarketResource={sellMarketResource} setCollapsedFacilities={setCollapsedFacilities} setFacilityAutoRepair={setFacilityAutoRepair} setFacilityOptionalInputEnabled={setFacilityOptionalInputEnabled} setFacilityProductionActive={setFacilityProductionActive} setFacilityProductionCycle={setFacilityProductionCycle} setMarketAutomation={setMarketAutomation} setOnlyInStock={setOnlyInStock} setShowActiveRecipeInputs={setShowActiveRecipeInputs} showActiveRecipeInputs={showActiveRecipeInputs} startResearch={startResearch} tutorial={tutorialPresentation} upgradeFacility={upgradeFacility} />}
        </ScrollView>}
        {tutorial.completedWelcome ? <WorkspaceDock activeScreen={activeView} onNavigate={navigateWorkspace} /> : <View style={styles.bottomNavigation}>{(isInventoryTutorialOpen || isInventoryTutorialMinimized || firstFacilityTutorialStep === 'inventory-transition'
          ? [tabs[0], tabs[1], tabs[2]]
          : tutorialStep === 5 || isFirstFacilityTutorialOpen || isProductionTutorialOpen || isBuildFacilityTutorialOpen || isConstructionTutorialOpen || isFacilityChoiceTutorialOpen || isConstructionConfirmationTutorialOpen
            ? [tabs[0], tabs[2]]
            : [tabs[0]]
        ).map((tab) => <TutorialNavigationItem
          active={activeView === tab.key}
          highlight={(tutorialStep === 5 && activeView !== 'production' && tab.key === 'production') || ((isInventoryTutorialOpen || firstFacilityTutorialStep === 'inventory-transition') && tab.key === 'inventory')}
          icon={tab.icon ?? 'circle-outline'}
          key={tab.key}
          label={tab.label}
          onLayout={tab.key === 'production' ? measureFacilityTab : undefined}
          navigationRef={tab.key === 'production' ? facilityTabRef : undefined}
          onPress={() => {
            if ((isInventoryTutorialOpen || firstFacilityTutorialStep === 'inventory-transition') && tab.key === 'inventory') {
              setActiveView('inventory');
              setTutorialStage({ kind: 'inventory' });
              return;
            }
            setActiveView(tab.key);
            if (isInventoryTutorialOpen) { setTutorialStage({ kind: 'inventory' }); return; }
            if (tab.key === 'production') setTutorialStage({ kind: hasStartedProductionTutorial ? 'build-facility' : 'production' });
          }}
        />)}</View>}
      </View>
      <FacilityConstructionDialog facilities={facilities} finance={finance} inventory={inventory} isConstructionTutorial={isConstructionTutorialOpen || isFacilityChoiceTutorialOpen} isConstructionConfirmationTutorial={isConstructionConfirmationTutorialOpen || !tutorial.completedWelcome} isFacilitySelectionEnabled={isConstructionTutorialOpen || isFacilityChoiceTutorialOpen} isConstructionYardOpen={isConstructionYardOpen} market={market} onBuyMissingConstructionInputs={() => { if (pendingConstruction) buyMissingConstructionInputs(pendingConstruction.facilityType, pendingConstruction.sizeHectares); }} onCloseConstructionYard={() => dismissTutorialOrGameDialog(() => setIsConstructionYardOpen(false))} onConfirmConstruction={() => { const isFirstFacility = facilities.getAll().length === 0; if (pendingConstruction && buildFacility(pendingConstruction.facilityType, pendingConstruction.sizeHectares)) { if (isFirstFacility && !tutorial.completedWelcome) { setFirstBuiltFacilityType(pendingConstruction.facilityType); setTutorialStage({ kind: 'first-facility' }); } setPendingConstruction(null); } }} onConfirmDestruction={() => { if (pendingDestruction && sellFacility(pendingDestruction)) setPendingDestruction(null); }} onDismissConstruction={() => dismissTutorialOrGameDialog(() => setPendingConstruction(null))} onDismissDestruction={() => dismissTutorialOrGameDialog(() => setPendingDestruction(null))} onSelectConstructionSize={(sizeHectares) => setPendingConstruction((current) => current ? { ...current, sizeHectares } : current)} onSelectFacility={(facilityType) => { if (isConstructionTutorialOpen) { setTutorialStage({ kind: 'facility-choice' }); return; } setIsConstructionYardOpen(false); setPendingConstruction({ facilityType, sizeHectares: getFacilityDefaultSize(facilityType) }); if (!tutorial.completedWelcome) setTutorialStage({ kind: 'construction-confirmation' }); }} pendingConstruction={pendingConstruction} pendingDestruction={pendingDestruction} />
      <PrestigeDialog currentGameTimeMs={lastProcessedAtMs} facilityConditions={facilities.getAll().map((facility) => facility.getView().facilityCondition)} isOpen={isPrestigeOpen} onClose={() => dismissTutorialOrGameDialog(() => setIsPrestigeOpen(false))} summary={prestigeSummary} />

      {!tutorial.completedWelcome && ((activeView === 'company' && !isTutorialOpen) || (activeView === 'production' && tutorialStage === null) || isInventoryTutorialMinimized) && <Portal><View style={styles.tutorialReopenControl}><Pressable accessibilityLabel="Reopen tutorial" accessibilityRole="button" onPress={reopenTutorial} style={styles.tutorialReopenButton}><Image accessibilityLabel="Simulucius" resizeMode="contain" source={SIMULUCIUS_TUTORIAL_BUTTON} style={styles.tutorialReopenCharacter} /></Pressable><IconButton accessibilityLabel="Exit tutorial" icon="close" onPress={() => { void completeWelcomeTutorial(); }} size={16} style={styles.tutorialReopenCloseButton} /></View></Portal>}
      <TutorialGuideDialog balance={formatCurrency(finance.getBalance())} companyOverviewLayout={companyOverviewLayout} facilityTabLayout={facilityTabLayout} elapsedTime={formatElapsedTime(elapsedForegroundTimeMs)} onBack={() => { const previousStage = tutorialStage ? getPreviousTutorialStage(tutorialStage) : null; if (previousStage) setTutorialStage(previousStage); }} onDismiss={dismissTutorial} onExit={() => { void completeWelcomeTutorial(); }} onJumpToTutorial={jumpToTutorial} onNext={() => { if (!tutorialStage) return; const nextStage = getNextTutorialStage(tutorialStage); if (!nextStage) return; setTutorialStage(nextStage); if (nextStage.kind === 'production') setActiveView('production'); }} tutorial={tutorialStagePresentation} visible={isTutorialOpen && activeView === 'company'} />
      <ProductionTutorialDialog onBack={() => { const previousStage = tutorialStage ? getPreviousTutorialStage(tutorialStage) : null; if (previousStage) { setActiveView('company'); setTutorialStage(previousStage); } }} onClose={() => { setHasStartedProductionTutorial(true); setTutorialStage({ kind: 'build-facility' }); }} onDismiss={dismissTutorial} onExit={() => { void completeWelcomeTutorial(); }} onJumpToTutorial={jumpToTutorial} tutorial={tutorialStagePresentation} visible={isProductionTutorialOpen && activeView === 'production'} />
      <BuildFacilityTutorialDialog highlightLayout={buildFacilityButtonLayout} onBack={() => { setHasStartedProductionTutorial(false); setTutorialStage({ kind: 'production' }); }} onDismiss={dismissTutorial} onExit={() => { void completeWelcomeTutorial(); }} onJumpToTutorial={jumpToTutorial} onNext={() => { setIsConstructionYardOpen(true); setTutorialStage({ kind: 'construction' }); }} tutorial={tutorialStagePresentation} visible={isBuildFacilityTutorialOpen && activeView === 'production'} />
      <ConstructionTutorialDialog onBack={() => { setIsConstructionYardOpen(false); setTutorialStage({ kind: 'build-facility' }); }} onExit={() => { void completeWelcomeTutorial(); }} onJumpToTutorial={jumpToTutorial} onNext={() => setTutorialStage({ kind: 'facility-choice' })} tutorial={tutorialStagePresentation} visible={isConstructionTutorialOpen && activeView === 'production'} />
      <FacilityChoiceTutorialDialog onBack={() => setTutorialStage({ kind: 'construction' })} onExit={() => { void completeWelcomeTutorial(); }} onJumpToTutorial={jumpToTutorial} onNext={advancePastFacilityChoice} tutorial={tutorialStagePresentation} visible={isFacilityChoiceTutorialOpen && activeView === 'production'} />
      <ConstructionConfirmationTutorialDialog onBack={() => { setPendingConstruction(null); setIsConstructionYardOpen(true); setTutorialStage({ kind: 'facility-choice' }); }} onExit={() => { void completeWelcomeTutorial(); }} onJumpToTutorial={jumpToTutorial} onNext={advancePastConstructionConfirmation} tutorial={tutorialStagePresentation} visible={isConstructionConfirmationTutorialOpen} />
      <FirstFacilityTutorialDialog focus={firstFacilityTutorialFocus} focusLayout={firstFacilityFocusLayout} facilityType={firstBuiltFacilityType} nextLabel={firstFacilityTutorialStep === 'inventory-transition' ? 'Go to Inventory' : undefined} recipeName={firstFacilityTutorialRecipeName} research={research} onBack={retreatFirstFacilityTutorial} onDismiss={dismissTutorial} onExit={() => { void completeWelcomeTutorial(); }} onJumpToTutorial={jumpToTutorial} onNext={advanceFirstFacilityTutorial} step={firstFacilityTutorialStep ?? 'overview'} tutorial={tutorialStagePresentation} visible={isFirstFacilityTutorialOpen && activeView === 'production'} />
      <InventoryTutorialDialog inventoryResource={tutorialPresentation.inventoryResource ?? null} onBack={() => { const previousStage = tutorialStage ? getPreviousTutorialStage(tutorialStage) : null; if (previousStage) { setActiveView(previousStage.kind === 'inventory' || previousStage.kind === 'inventory-resource' ? 'inventory' : 'production'); setTutorialStage(previousStage); } }} onDismiss={dismissTutorial} onExit={() => { void completeWelcomeTutorial(); }} onJumpToTutorial={jumpToTutorial} onNext={() => { if (tutorialStage?.kind === 'inventory') setTutorialStage({ kind: 'inventory-resource' }); else void completeWelcomeTutorial(); }} tutorial={tutorialStagePresentation} visible={isInventoryTutorialOpen && activeView === 'inventory'} />
      {(tutorial.completedWelcome || firstFacilityTutorialStep === 'footprint' || firstFacilityTutorialStep === 'research') && (firstFacilityTutorialStep === 'research' ? <Portal><ActiveProcessesOverlay currentGameTimeMs={lastProcessedAtMs} customerPipelineProgress={customerPipelineProgress} facilities={facilities} initiallyOpen inventory={inventory} maximumOpenOrders={maximumOpenOrders} onCompleteProcess={completeActivityInstantly} research={research} salesOrders={salesOrders} showInstantCompletion={isAdminDashboardAvailable} /></Portal> : <ActiveProcessesOverlay currentGameTimeMs={lastProcessedAtMs} customerPipelineProgress={customerPipelineProgress} facilities={facilities} initiallyOpen={firstFacilityTutorialStep === 'footprint'} inventory={inventory} maximumOpenOrders={maximumOpenOrders} onCompleteProcess={completeActivityInstantly} research={research} salesOrders={salesOrders} showInstantCompletion={isAdminDashboardAvailable} />)}
    </SafeAreaView>
  );
}

