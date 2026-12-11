import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button, ProgressBar, Text } from 'react-native-paper';
import type { Finance } from '@/game/finance';
import { FACILITIES, type FacilityCollection } from '@/game/facilities';
import { getRecipe } from '@/game/recipes';
import { calculateDiminishingBonus } from '@/game/core/math/scaling';
import { RESEARCH_PROJECTS, describeResearchEffect, getResearchProject, getResourceQualityResearchProjectId, getResourceResearchLevel, type ResearchChainId, type ResearchLedger, type ResearchProjectDefinition, type ResearchProjectId } from '@/game/research';
import { RESOURCE_TYPES } from '@/game/resources';
import { LOCAL_MARKET_NETWORK_EXPANSION_PER_MINUTE, type Market } from '@/game/market';
import type { GateRequirement } from '@/game/gates';
import type { ResearchAvailability } from '@/game/core/stores';
import { colors } from '@/theme';
import { APP_ICONS, RECIPE_ICONS, RESOURCE_ICONS } from '@/icons';
import { formatCurrency as formatCurrencyWithSymbol, formatDuration, formatElapsedTime, getColorClass } from '@/utils';
import { TooltipMaterialIcon, TooltipTextIcon } from '@/ui/dashboard/components/Tooltip';
import { styles as dashboardStyles } from '@/ui/dashboard/helpers/dashboard.styles';

const CHAIN_DETAILS: Record<ResearchChainId, { eyebrow: string; icon: string; title: string; subtitle: string }> = {
  'capital-grants': { eyebrow: 'CAPITAL', icon: 'bank-outline', title: 'Capital grants', subtitle: 'Fund staged company investment with one-time research grants.' },
  'sales-capacity': { eyebrow: 'SALES', icon: 'handshake-outline', title: 'Sales capacity', subtitle: 'Increase the number of customer orders your company may keep open.' },
  'sales-order-value-limit': { eyebrow: 'SALES', icon: 'scale-balance', title: 'Order scope', subtitle: 'Raise the share of company assets a customer order may request.' },
  'sales-targeting': { eyebrow: 'SALES', icon: 'bullseye-arrow', title: 'Sales targeting', subtitle: 'Focus customer offers on goods your company has produced.' },
  'bid-value': { eyebrow: 'SALES', icon: 'cash-multiple', title: 'Bid value', subtitle: 'Increase the premium paid by customer orders.' },
  'relationship-management': { eyebrow: 'SALES', icon: 'account-heart-outline', title: 'Relationship management', subtitle: 'Improve trust retention and soften losses from rejected or expired orders.' },
  'sales-intelligence': { eyebrow: 'SALES', icon: 'brain', title: 'Sales intelligence', subtitle: 'Reduce pressure offers, grow bundle maturity, and improve premium floors.' },
  'local-market-network': { eyebrow: 'MARKET', icon: 'storefront-outline', title: 'Local market network', subtitle: 'Expand local market depth so each trade shifts prices less.' },
  'market-diffusion-network': { eyebrow: 'MARKET', icon: 'transit-connection-variant', title: 'Market diffusion network', subtitle: 'Increase the rate at which local and regional markets rebalance.' },
  'research-capacity': { eyebrow: 'RESEARCH', icon: 'flask-plus-outline', title: 'Research capacity', subtitle: 'Unlock additional research slots so projects can run simultaneously.' },
  'repair-technician': { eyebrow: 'MAINTENANCE', icon: 'wrench-clock-outline', title: 'Repair automation', subtitle: 'Let your technicians monitor condition and repair selected facilities automatically.' },
  'recipe-unlocks': { eyebrow: 'RECIPES', icon: 'flask-outline', title: 'Recipe research', subtitle: 'Unlock production recipes for your facilities.' },
  'resource-quality': { eyebrow: 'QUALITY', icon: APP_ICONS.quality, title: 'Resource quality', subtitle: 'Raise each resource’s produced quality through an unlimited research chain.' },
};

type ResearchGroupId = 'capital-grants' | 'sales' | 'research-capacity' | 'maintenance' | 'recipe-unlocks' | 'resource-quality';
type ResearchGroup = { eyebrow: string; icon: string; id: ResearchGroupId; title: string; subtitle: string; chainIds: readonly ResearchChainId[] };

const RESEARCH_GROUPS: readonly ResearchGroup[] = [
  { id: 'capital-grants', chainIds: ['capital-grants'], eyebrow: 'CAPITAL', icon: 'bank-outline', title: 'Capital grants', subtitle: 'Fund staged company investment with one-time research grants.' },
  { id: 'sales', chainIds: ['sales-capacity', 'sales-order-value-limit', 'sales-targeting', 'bid-value', 'relationship-management', 'sales-intelligence', 'market-diffusion-network', 'local-market-network'], eyebrow: 'SALES', icon: 'handshake-outline', title: 'Sales research', subtitle: 'Grow your pipeline, improve trust outcomes, sharpen offers, and improve market reach.' },
  { id: 'research-capacity', chainIds: ['research-capacity'], eyebrow: 'RESEARCH', icon: 'flask-plus-outline', title: 'Research capacity', subtitle: 'Unlock additional research slots so projects can run simultaneously.' },
  { id: 'maintenance', chainIds: ['repair-technician'], eyebrow: 'MAINTENANCE', icon: 'wrench-clock-outline', title: 'Repair automation', subtitle: 'Unlock more facilities that can use threshold-based auto-repair.' },
  { id: 'recipe-unlocks', chainIds: ['recipe-unlocks'], eyebrow: 'RECIPES', icon: 'flask-outline', title: 'Recipe research', subtitle: 'Unlock production recipes for your facilities.' },
  { id: 'resource-quality', chainIds: ['resource-quality'], eyebrow: 'QUALITY', icon: APP_ICONS.quality, title: 'Resource quality', subtitle: 'Raise each resource’s produced quality through an unlimited research chain.' },
];

type ResearchSeries = { completedCount: number; project: ResearchProjectDefinition; projects: readonly ResearchProjectDefinition[]; unlimited: boolean };
type ResearchScreen = 'portfolio' | 'queue' | 'field' | 'project';

function getSeriesKey(project: ResearchProjectDefinition): string {
  if (project.effect.kind === 'recipe-unlock' || project.effect.kind === 'recipe-work-speed-bonus') return `recipe:${project.effect.recipeName}`;
  if (project.effect.kind === 'resource-production-quality') return `quality:${project.effect.resourceType}`;
  return `chain:${project.chainId}`;
}

const formatCurrency = (value: number) => formatCurrencyWithSymbol(value).replace(/\s*€/u, '');

function isRecipeProjectForConstructedFacility(project: ResearchProjectDefinition, facilities: FacilityCollection): boolean {
  if (project.effect.kind !== 'recipe-unlock' && project.effect.kind !== 'recipe-work-speed-bonus') return false;
  const recipeName = project.effect.recipeName;
  return Object.values(FACILITIES).some((facility) => facility.recipes.some((recipe) => recipe.name === recipeName) && facilities.has(facility.type));
}

function CurrencyValue({ value }: { value: number }) {
  return <View style={localStyles.iconValueRow}><TooltipMaterialIcon color={colors.muted} label="Currency" name={APP_ICONS.coin} size={15} /><Text style={dashboardStyles.cardDescription}>{formatCurrency(value)}</Text></View>;
}

function isRequirementFulfilled(requirement: GateRequirement, availability: ResearchAvailability): boolean {
  if (availability.unmetReasons.length === 0) return true;
  const label = requirement.kind === 'minimum-prestige' ? String(requirement.minimumPrestige) : requirement.kind === 'starting-condition' ? requirement.label : requirement.label;
  return !availability.unmetReasons.some((reason) => reason.toLowerCase().includes(label.toLowerCase()));
}

function getRecipeTimeComparison(project: ResearchProjectDefinition): { before: string; after: string } | null {
  if (project.effect.kind !== 'recipe-work-speed-bonus') return null;
  const recipe = getRecipe(project.effect.recipeName);
  const beforeBonus = calculateDiminishingBonus(Math.max(0, project.effect.level - 1), 0.75, 0.35);
  const afterBonus = calculateDiminishingBonus(project.effect.level, 0.75, 0.35);
  return { before: formatDuration(recipe.requiredWork / (1 + beforeBonus)), after: formatDuration(recipe.requiredWork / (1 + afterBonus)) };
}

function getResearchSeries(projects: readonly ResearchProjectDefinition[], completedIds: readonly string[]): ResearchSeries[] {
  const projectsBySeries = new Map<string, ResearchProjectDefinition[]>();
  for (const project of projects) {
    const seriesId = project.effect.kind === 'recipe-unlock' || project.effect.kind === 'recipe-work-speed-bonus'
      ? project.effect.recipeName
      : project.effect.kind === 'resource-production-quality'
        ? project.effect.resourceType
      : project.chainId;
    projectsBySeries.set(seriesId, [...(projectsBySeries.get(seriesId) ?? []), project]);
  }

  return Array.from(projectsBySeries.values()).map((seriesProjects) => {
    const orderedProjects = [...seriesProjects].sort((left, right) => left.tier - right.tier);
    const resourceQuality = orderedProjects[0]?.effect.kind === 'resource-production-quality' ? orderedProjects[0].effect : null;
    if (resourceQuality) {
      return { completedCount: getResourceResearchLevel(resourceQuality.resourceType, completedIds), project: orderedProjects[0], projects: orderedProjects, unlimited: true };
    }
    const completedCount = orderedProjects.filter((project) => completedIds.includes(project.id)).length;
    return { completedCount, project: orderedProjects.find((project) => !completedIds.includes(project.id)) ?? orderedProjects[orderedProjects.length - 1], projects: orderedProjects, unlimited: false };
  });
}

function getProjectsForGroup(group: ResearchGroup, completedIds: readonly string[], facilities: FacilityCollection, showOnlyConstructedRecipes: boolean): ResearchProjectDefinition[] {
  const fixedProjects = RESEARCH_PROJECTS.filter((project) => group.chainIds.includes(project.chainId)
    && (project.chainId !== 'recipe-unlocks' || !showOnlyConstructedRecipes || isRecipeProjectForConstructedFacility(project, facilities)));
  if (!group.chainIds.includes('resource-quality')) return fixedProjects;
  return RESOURCE_TYPES.filter((resourceType) => !showOnlyConstructedRecipes || Object.values(FACILITIES).some((facility) => facilities.has(facility.type) && facility.recipes.some((recipe) => recipe.outputs.some((output) => output.resourceType === resourceType)))).flatMap((resourceType) => {
    const nextLevel = getResourceResearchLevel(resourceType, completedIds) + 1;
    const project = getResearchProject(getResourceQualityResearchProjectId(resourceType, nextLevel));
    return project ? [project] : [];
  });
}

function getRecipeProjectIcon(project: ResearchProjectDefinition): string | null {
  return project.effect.kind === 'recipe-unlock' || project.effect.kind === 'recipe-work-speed-bonus'
    ? RECIPE_ICONS[project.effect.recipeName]
    : null;
}

function ProjectIcon({ project }: { project: ResearchProjectDefinition }) {
  const recipeIcon = getRecipeProjectIcon(project);
  const resourceIcon = project.effect.kind === 'resource-production-quality' ? RESOURCE_ICONS[project.effect.resourceType] : null;
  if (resourceIcon) return <TooltipTextIcon label={project.name}>{resourceIcon}</TooltipTextIcon>;
  return recipeIcon ? <TooltipTextIcon label={project.name}>{recipeIcon}</TooltipTextIcon> : <TooltipMaterialIcon color={colors.primary} label={CHAIN_DETAILS[project.chainId].title} name={CHAIN_DETAILS[project.chainId].icon} size={20} />;
}

export function ResearchView({
  finance,
  facilities,
  getAvailability,
  onCancel,
  onStart,
  market,
  research,
  onWorkspaceChange,
}: {
  facilities: FacilityCollection;
  finance: Finance;
  getAvailability: (projectId: ResearchProjectId) => ResearchAvailability;
  onCancel: (projectId: ResearchProjectId) => boolean;
  onStart: (projectId: ResearchProjectId) => boolean;
  market: Market;
  research: ResearchLedger;
  onWorkspaceChange?: () => void;
}) {
  const [selectedGroup, setSelectedGroup] = useState<ResearchGroupId | 'all'>('all');
  const [showOnlyConstructedRecipes, setShowOnlyConstructedRecipes] = useState(true);
  const [screen, setScreen] = useState<ResearchScreen>('portfolio');
  const [selectedSeriesKey, setSelectedSeriesKey] = useState<string | null>(null);
  const navigate = (next: ResearchScreen) => { setScreen(next); onWorkspaceChange?.(); };
  useEffect(() => {
    if (screen === 'portfolio') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setScreen(screen === 'project' ? 'field' : 'portfolio');
      onWorkspaceChange?.();
      return true;
    });
    return () => subscription.remove();
  }, [screen, onWorkspaceChange]);
  const activeProjects = research.getActiveProjects().flatMap((active) => {
    const project = getResearchProject(active.projectId);
    return project ? [{ active, project }] : [];
  });
  const activeProjectIds = new Set(activeProjects.map(({ project }) => project.id));
  const localMarketNetworkActivations = market.getLocalMarketNetworkActivations();
  const completedIds = research.getCompletedProjectIds();
  const completedCount = completedIds.length;
  const finiteCompletedCount = completedIds.filter((projectId) => RESEARCH_PROJECTS.some((project) => project.id === projectId)).length;
  const completion = RESEARCH_PROJECTS.length === 0 ? 0 : finiteCompletedCount / RESEARCH_PROJECTS.length;
  const visibleGroups = selectedGroup === 'all' ? RESEARCH_GROUPS : RESEARCH_GROUPS.filter((group) => group.id === selectedGroup);
  const visibleSeriesCount = RESEARCH_GROUPS.reduce((count, group) => count + getResearchSeries(getProjectsForGroup(group, completedIds, facilities, showOnlyConstructedRecipes), completedIds).length, 0);
  const selectedSeries = selectedSeriesKey === null ? null : visibleGroups.flatMap((group) => getResearchSeries(getProjectsForGroup(group, completedIds, facilities, showOnlyConstructedRecipes), completedIds)).find((series) => getSeriesKey(series.project) === selectedSeriesKey) ?? null;

  return (
    <View style={localStyles.layout}>
      {screen !== 'portfolio' && <Button accessibilityLabel={screen === 'project' ? 'Back to research field' : 'Back to research portfolio'} icon="arrow-left" onPress={() => navigate(screen === 'project' ? 'field' : 'portfolio')} style={localStyles.backButton}>{screen === 'project' ? 'Research field' : 'Research portfolio'}</Button>}
      {screen === 'portfolio' && <>
      <View style={localStyles.pageHeading}>
        <Text style={localStyles.pageEyebrow}>DEVELOPMENT OFFICE  /  05</Text>
        <Text style={localStyles.pageTitle}>Company research</Text>
        <Text style={localStyles.pageIntro}>Research advances while you play. Complete Research Capacity projects to run more projects simultaneously.</Text>
      </View>
      <View style={localStyles.researchCard}>
        <View style={localStyles.overviewHeader}>
          <View style={localStyles.overviewTitle}>
            <Text style={dashboardStyles.cardKicker}>PROGRESS OVERVIEW</Text>
            <Text variant="titleLarge">{`${completedCount} completed · quality research is unlimited`}</Text>
          </View>
          <View>
            <Text style={[localStyles.completionPercent, { color: getColorClass(completion) }]}>{`${Math.round(completion * 100)}%`}</Text>
            <Text style={localStyles.completionLabel}>Complete</Text>
          </View>
        </View>
        <ProgressBar accessible accessibilityLabel={`${finiteCompletedCount} of ${RESEARCH_PROJECTS.length} finite research projects completed`} color={getColorClass(completion)} progress={completion} style={localStyles.overviewProgress} />
      </View>
      <Pressable accessibilityLabel={`Open active research queue, ${activeProjects.length} projects and ${localMarketNetworkActivations.length} market activations`} accessibilityRole="button" onPress={() => navigate('queue')} style={localStyles.queueLink}>
        <View style={localStyles.queueLinkCopy}><Text style={localStyles.queueEyebrow}>LIVE WORK</Text><Text style={localStyles.queueTitle}>Active queue</Text><Text style={localStyles.queueSubtitle}>{`${activeProjects.length} research projects · ${localMarketNetworkActivations.length} market activations`}</Text></View><MaterialCommunityIcons color={colors.primary} name="arrow-right" size={24} />
      </Pressable>
      </>}
      {screen === 'queue' && <><View style={localStyles.pageHeading}><Text style={localStyles.pageEyebrow}>RESEARCH / LIVE WORK</Text><Text accessibilityRole="header" style={localStyles.pageTitle}>Active queue</Text><Text style={localStyles.pageIntro}>Review progress and cancel research for a full refund.</Text></View>{activeProjects.length === 0 && localMarketNetworkActivations.length === 0 && <Text style={localStyles.empty}>No research projects or market activations are running.</Text>}</>}
      {screen === 'queue' && activeProjects.map(({ active, project }) => (
        <View key={project.id} style={[localStyles.researchCard, localStyles.queueItem]}>
          <View style={localStyles.cardBody}>
            <Text style={dashboardStyles.cardKicker}>ACTIVE PROJECT</Text>
            <View style={localStyles.projectNameRow}><ProjectIcon project={project} /><Text style={localStyles.activeTitle} variant="titleLarge">{project.name}</Text></View>
            <View style={localStyles.iconValueRow}><TooltipMaterialIcon color={colors.muted} label="Elapsed research time" name={APP_ICONS.elapsedTime} size={15} /><Text style={[dashboardStyles.cardDescription, localStyles.timeLabel, { color: getColorClass(Math.min(1, active.progressMs / active.durationMs)) }]}>{`${formatElapsedTime(active.progressMs)} / ${formatElapsedTime(active.durationMs)}`}</Text></View>
            <View style={localStyles.progressTrack}>
              <ProgressBar accessible accessibilityLabel={`${project.name} progress ${formatElapsedTime(active.progressMs)} of ${formatElapsedTime(active.durationMs)}`} color={getColorClass(Math.min(1, active.progressMs / active.durationMs))} progress={Math.min(1, active.progressMs / active.durationMs)} style={localStyles.progress} />
            </View>
            <View style={[localStyles.iconValueRow, localStyles.paidCost]}><Text style={dashboardStyles.cardDescription}>Cost paid:</Text><CurrencyValue value={active.paidCost} /></View>
            <Button accessibilityLabel={`Cancel ${project.name} and refund ${formatCurrency(active.paidCost)}`} icon="close" mode="outlined" onPress={() => onCancel(project.id)} style={localStyles.cancelButton}>Cancel and refund <MaterialCommunityIcons color={colors.primary} name={APP_ICONS.coin} size={15} /> {formatCurrency(active.paidCost).replace(/\s*€/u, '')}</Button>
            <Text style={localStyles.cancelNote}>Cancellation refunds the full cost and resets this project’s progress.</Text>
          </View>
        </View>
      ))}
      {screen === 'queue' && localMarketNetworkActivations.map((activation) => {
        const project = getResearchProject(activation.projectId);
        const progress = Math.min(1, activation.appliedDepthIncrease / activation.totalDepthIncrease);
        const durationMs = activation.totalDepthIncrease / LOCAL_MARKET_NETWORK_EXPANSION_PER_MINUTE * 60_000;
        const elapsedMs = activation.appliedDepthIncrease / LOCAL_MARKET_NETWORK_EXPANSION_PER_MINUTE * 60_000;
        const title = `${project?.name ?? 'Local Market Network'} activation`;
        return <View key={activation.projectId} style={[localStyles.researchCard, localStyles.queueItem]}>
          <View style={localStyles.cardBody}>
            <Text style={dashboardStyles.cardKicker}>MARKET ACTIVATION</Text>
            <View style={localStyles.projectNameRow}><TooltipMaterialIcon color={colors.primary} label="Local market" name="storefront-outline" size={20} /><Text style={localStyles.activeTitle} variant="titleLarge">{title}</Text></View>
            <View style={localStyles.iconValueRow}><TooltipMaterialIcon color={colors.muted} label="Elapsed market activation time" name={APP_ICONS.elapsedTime} size={15} /><Text style={[dashboardStyles.cardDescription, localStyles.timeLabel, { color: getColorClass(progress) }]}>{`${formatElapsedTime(elapsedMs)} / ${formatElapsedTime(durationMs)}`}</Text></View>
            <View style={localStyles.progressTrack}><ProgressBar accessible accessibilityLabel={`${title} progress ${formatElapsedTime(elapsedMs)} of ${formatElapsedTime(durationMs)}`} color={getColorClass(progress)} progress={progress} style={localStyles.progress} /></View>
            <Text style={[dashboardStyles.cardDescription, localStyles.activationNote]}>Adding local market stock and benchmark capacity at 5% of each resource’s initial local supply per minute.</Text>
          </View>
        </View>;
      })}
      {screen === 'portfolio' && <View style={localStyles.portfolioFields}>
        <Text style={localStyles.filterLabel}>RESEARCH FIELDS</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Browse all research, ${visibleSeriesCount} series`} onPress={() => { setSelectedGroup('all'); navigate('field'); }} style={localStyles.fieldLink}><MaterialCommunityIcons color={colors.primary} name="view-grid-outline" size={22} /><View style={localStyles.fieldCopy}><Text style={localStyles.fieldName}>All research</Text><Text style={localStyles.fieldDescription}>{visibleSeriesCount} series across every field</Text></View><MaterialCommunityIcons color={colors.muted} name="chevron-right" size={22} /></Pressable>
        {RESEARCH_GROUPS.map((group) => {
          const seriesCount = getResearchSeries(getProjectsForGroup(group, completedIds, facilities, showOnlyConstructedRecipes), completedIds).length;
          return <Pressable accessibilityRole="button" accessibilityLabel={`Browse ${group.title}, ${seriesCount} series`} key={group.id} onPress={() => { setSelectedGroup(group.id); navigate('field'); }} style={localStyles.fieldLink}><MaterialCommunityIcons color={colors.primary} name={group.icon as never} size={22} /><View style={localStyles.fieldCopy}><Text style={localStyles.fieldName}>{group.title}</Text><Text style={localStyles.fieldDescription}>{`${seriesCount} series · ${group.subtitle}`}</Text></View><MaterialCommunityIcons color={colors.muted} name="chevron-right" size={22} /></Pressable>;
        })}
      </View>}
      {screen === 'field' && <View style={localStyles.fieldHeading}><Text style={localStyles.pageEyebrow}>RESEARCH / BROWSE</Text><Text accessibilityRole="header" style={localStyles.pageTitle}>{selectedGroup === 'all' ? 'All research' : RESEARCH_GROUPS.find((group) => group.id === selectedGroup)?.title}</Text><Text style={localStyles.pageIntro}>Choose a series to inspect its next project and requirements.</Text></View>}
      {screen === 'field' && visibleGroups.map((group) => {
        const chainProjects = getProjectsForGroup(group, completedIds, facilities, showOnlyConstructedRecipes);
        const displayedSeries = getResearchSeries(chainProjects, completedIds)
          .sort((left, right) => Number(activeProjectIds.has(right.project.id)) - Number(activeProjectIds.has(left.project.id))
            || Number(getAvailability(right.project.id).startable) - Number(getAvailability(left.project.id).startable)
            || left.project.name.localeCompare(right.project.name));
        return (
          <View key={group.id} style={localStyles.chain}>
            <View style={localStyles.chainHeading}>
              <Text style={localStyles.groupEyebrow}>{group.eyebrow}</Text>
              <Text style={localStyles.groupTitle}>{group.title}</Text>
              <Text style={localStyles.groupIntro}>{group.subtitle}</Text>
            </View>
            {(group.id === 'recipe-unlocks' || group.id === 'resource-quality') && <Button compact mode={showOnlyConstructedRecipes ? 'contained' : 'outlined'} onPress={() => setShowOnlyConstructedRecipes((current) => !current)} style={localStyles.scopeButton}>{showOnlyConstructedRecipes ? 'Constructed facilities only' : group.id === 'resource-quality' ? 'All resources' : 'All facility recipes'}</Button>}
            {displayedSeries.map((series) => {
              const availability = getAvailability(series.project.id);
              const status = completedIds.includes(series.project.id) ? 'Completed' : activeProjectIds.has(series.project.id) ? 'In progress' : availability.startable ? 'Ready to start' : 'Locked';
              return <View key={getSeriesKey(series.project)} style={localStyles.seriesRow}><ProjectIcon project={series.project} /><Pressable accessibilityRole="button" accessibilityLabel={`Open ${series.project.name}, ${status}`} onPress={() => { setSelectedSeriesKey(getSeriesKey(series.project)); navigate('project'); }} style={localStyles.seriesOpen}><View style={localStyles.seriesCopy}><Text style={localStyles.seriesName}>{series.project.name}</Text><Text style={localStyles.seriesMeta}>{`${status} · ${series.unlimited ? `Level ${series.completedCount}` : `${series.completedCount}/${series.projects.length}`} · ${availability.usesFreeGrant ? 'Free tutorial grant' : formatCurrencyWithSymbol(availability.cost)} · ${formatElapsedTime(availability.durationMs)}`}</Text></View><MaterialCommunityIcons color={colors.muted} name="chevron-right" size={20} /></Pressable></View>;
            })}
            {displayedSeries.length === 0 && <Text style={localStyles.empty}>No series match the current facility filter.</Text>}
          </View>
        );
      })}
      {screen === 'project' && selectedSeries && <><Text style={localStyles.pageEyebrow}>RESEARCH / PROJECT</Text><ResearchProjectCard activeProjectIds={activeProjectIds} availability={getAvailability(selectedSeries.project.id)} completed={completedIds.includes(selectedSeries.project.id)} onStart={onStart} project={selectedSeries.project} seriesCompletedCount={selectedSeries.completedCount} seriesProjectCount={selectedSeries.projects.length} seriesUnlimited={selectedSeries.unlimited} />{activeProjectIds.has(selectedSeries.project.id) && <Button icon="clock-outline" onPress={() => navigate('queue')}>Open active queue</Button>}</>}
      {screen === 'project' && !selectedSeries && <Text style={localStyles.empty}>This series is not available under the current facility filter. Return to the field to change the filter.</Text>}
      {(screen === 'portfolio' || screen === 'project') && <View style={[localStyles.iconValueRow, localStyles.balanceHint]}><Text>Available balance:</Text><CurrencyValue value={finance.getBalance()} /></View>}
    </View>
  );
}

function ResearchProjectCard({ activeProjectIds, availability, completed, onStart, project, seriesCompletedCount, seriesProjectCount, seriesUnlimited }: {
  activeProjectIds: ReadonlySet<ResearchProjectId>;
  availability: ResearchAvailability;
  completed: boolean;
  onStart: (projectId: ResearchProjectId) => boolean;
  project: ResearchProjectDefinition;
  seriesCompletedCount: number;
  seriesProjectCount: number;
  seriesUnlimited: boolean;
}) {
  const isActive = activeProjectIds.has(project.id);
  const status = completed ? 'Completed' : isActive ? 'In progress' : availability.startable ? 'Ready to start' : 'Locked';
  const recipeTimeComparison = getRecipeTimeComparison(project);
  const requirementRows = project.requirements.map((requirement) => { const fulfilled = isRequirementFulfilled(requirement, availability); return <View key={`checked-${requirement.kind}-${getRequirementDescription(requirement)}`} style={localStyles.requirementRow}><TooltipMaterialIcon color={fulfilled ? colors.primary : colors.error} label={fulfilled ? 'Requirement met' : 'Requirement not met'} name={fulfilled ? 'check-circle-outline' : 'close-circle-outline'} size={16} /><Text style={localStyles.requirementText}>{getRequirementDescription(requirement)}</Text></View>; });
  return (
    <View style={[localStyles.researchCard, !completed && !isActive && !availability.startable && localStyles.lockedCard]}>
      <View style={localStyles.cardBody}>
        <View style={localStyles.projectHeader}><View style={localStyles.projectTitle}><View style={localStyles.projectNameRow}><ProjectIcon project={project} /><Text variant="titleMedium">{project.name}</Text></View><View style={localStyles.iconValueRow}><MaterialCommunityIcons color={colors.muted} name={APP_ICONS.coin} size={15} /><Text style={dashboardStyles.cardDescription}>{availability.usesFreeGrant ? 'Free tutorial grant · 10× faster' : formatCurrency(availability.cost)}</Text><MaterialCommunityIcons color={colors.muted} name={APP_ICONS.elapsedTime} size={15} /><Text style={dashboardStyles.cardDescription}>{formatElapsedTime(availability.durationMs)}</Text></View></View><Text style={[localStyles.status, completed ? localStyles.completedStatus : availability.startable ? localStyles.readyStatus : localStyles.lockedStatus]}>{status}</Text></View>
        <View style={localStyles.seriesProgressHeader}><Text style={dashboardStyles.cardKicker}>RESEARCH CHAIN</Text><Text style={dashboardStyles.cardKicker}>{seriesUnlimited ? `Level ${seriesCompletedCount}` : `${seriesCompletedCount} / ${seriesProjectCount}`}</Text></View>
        {seriesUnlimited ? <Text style={dashboardStyles.cardDescription}>No final level. Each completed level unlocks the next.</Text> : <View style={localStyles.seriesProgressTrack}><ProgressBar accessible accessibilityLabel={`${seriesCompletedCount} of ${seriesProjectCount} research projects completed in this chain`} color={getColorClass(seriesProjectCount === 0 ? 0 : seriesCompletedCount / seriesProjectCount)} progress={seriesProjectCount === 0 ? 0 : seriesCompletedCount / seriesProjectCount} style={localStyles.seriesProgress} /></View>}
        {recipeTimeComparison && <View style={localStyles.recipeTimeComparison}><MaterialCommunityIcons color={colors.muted} name={APP_ICONS.elapsedTime} size={15} /><Text style={dashboardStyles.cardDescription}>Recipe time: {recipeTimeComparison.before} → {recipeTimeComparison.after}</Text></View>}
        <Text style={[dashboardStyles.cardDescription, localStyles.reward]}>{`Completion reward: ${describeResearchEffect(project.effect)}`}</Text><Text style={[dashboardStyles.cardKicker, localStyles.requirementsHeading]}>REQUIREMENTS</Text>{requirementRows}{!completed && !isActive && !availability.startable && availability.unmetReasons.map((reason) => <Text accessibilityLabel={`Locked condition: ${reason}`} key={reason} style={localStyles.unmetRequirement}>{reason}</Text>)}{completed && <Text style={localStyles.completedStatus}>Reward applied permanently.</Text>}{!completed && !isActive && <Button accessibilityLabel={`Start ${project.name}`} disabled={!availability.startable} mode="contained" onPress={() => onStart(project.id)} style={localStyles.startButton}>Start research</Button>}
      </View>
    </View>
  );
}

function getRequirementDescription(requirement: GateRequirement): string {
  switch (requirement.kind) {
    case 'achievement': return `Achievement: ${requirement.label}`;
    case 'minimum-prestige': return `Prestige: ${requirement.minimumPrestige}`;
    case 'research': return `Research: ${requirement.label}`;
    case 'starting-condition': return `Starting condition: ${requirement.label}`;
  }
}

const localStyles = StyleSheet.create({
  backButton: { alignSelf: 'flex-start', marginBottom: 8, marginLeft: -8 },
  empty: { color: '#59666A', fontSize: 14, lineHeight: 21, paddingVertical: 16 },
  fieldCopy: { flex: 1, gap: 3 },
  fieldDescription: { color: '#59666A', fontSize: 12, lineHeight: 18 },
  fieldHeading: { borderBottomColor: '#172C35', borderBottomWidth: 2, gap: 5, paddingBottom: 16 },
  fieldLink: { alignItems: 'center', borderBottomColor: '#D5CABB', borderBottomWidth: 1, flexDirection: 'row', gap: 12, minHeight: 74, paddingVertical: 12 },
  fieldName: { color: '#172C35', fontSize: 17, fontWeight: '800' },
  portfolioFields: { borderTopColor: '#172C35', borderTopWidth: 2, marginTop: 24, paddingTop: 14 },
  queueEyebrow: { color: '#A44428', fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  queueItem: { marginBottom: 12 },
  queueLink: { alignItems: 'center', backgroundColor: '#FFFCF5', borderColor: '#D5CABB', borderWidth: 1, flexDirection: 'row', gap: 12, marginTop: 14, minHeight: 88, padding: 16 },
  queueLinkCopy: { flex: 1, gap: 3 },
  queueSubtitle: { color: '#59666A', fontSize: 12 },
  queueTitle: { color: '#172C35', fontSize: 19, fontWeight: '800' },
  seriesCopy: { flex: 1, gap: 4 },
  seriesMeta: { color: '#59666A', fontSize: 12, lineHeight: 18 },
  seriesName: { color: '#172C35', fontSize: 15, fontWeight: '800' },
  seriesOpen: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 10, minHeight: 48 },
  seriesRow: { alignItems: 'center', backgroundColor: '#FFFCF5', borderBottomColor: '#D5CABB', borderBottomWidth: 1, flexDirection: 'row', gap: 10, minHeight: 72, padding: 12 },
  activeTitle: { color: '#172C35', fontWeight: '700', marginTop: 4 },
  activationNote: { color: colors.muted, marginTop: 12 },
  balanceHint: { color: colors.muted, marginTop: 4, textAlign: 'right' },
  cancelButton: { marginTop: 12 },
  cancelNote: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  cardBody: { width: '100%' },
  chain: { marginTop: 24 },
  chainHeading: { borderBottomColor: '#B64D2B', borderBottomWidth: 2, gap: 4, marginBottom: 12, paddingBottom: 10 },
  completionLabel: { color: colors.muted, fontSize: 12, textAlign: 'right' },
  completionPercent: { color: colors.primary, fontSize: 24, fontWeight: '700', textAlign: 'right' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  filterLabel: { color: '#A44428', flexBasis: '100%', fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginBottom: 2 },
  filterButton: { minHeight: 44 },
  groupEyebrow: { color: '#A44428', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
  groupTitle: { color: '#172C35', fontSize: 22, fontWeight: '800', lineHeight: 28 },
  groupIntro: { color: '#59666A', fontSize: 13, lineHeight: 19 },
  iconValueRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  completedStatus: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  lockedCard: { backgroundColor: '#F3EDE3' },
  lockedStatus: { color: colors.muted },
  layout: { width: '100%' },
  pageHeading: { borderBottomColor: '#B64D2B', borderBottomWidth: 3, gap: 5, marginBottom: 16, paddingBottom: 16 },
  pageEyebrow: { color: '#A44428', fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  pageTitle: { color: '#172C35', fontSize: 32, fontWeight: '800', letterSpacing: -0.8, lineHeight: 38 },
  pageIntro: { color: '#59666A', fontSize: 14, lineHeight: 21 },
  overviewHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  overviewProgress: { borderRadius: 6, height: 8, marginTop: 12 },
  overviewTitle: { flex: 1 },
  paidCost: { marginTop: 12 },
  progress: { borderRadius: 6, height: 8 },
  progressTrack: { height: 8, marginTop: 10 },
  projectCardWrap: { marginBottom: 12 },
  projectHeader: { alignItems: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' },
  projectNameRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  projectTitle: { flex: 1, marginRight: 12 },
  readyStatus: { color: colors.primary },
  researchCard: { backgroundColor: '#FFFCF5', borderColor: '#D5CABB', borderLeftColor: '#B64D2B', borderLeftWidth: 3, borderRadius: 2, borderWidth: 1, padding: 16, width: '100%' },
  requirement: { color: colors.muted, display: 'none', flex: 1, fontSize: 12, lineHeight: 18 },
  requirementText: { color: colors.muted, flex: 1, fontSize: 12, lineHeight: 18 },
  requirementRow: { alignItems: 'center', flexDirection: 'row', gap: 6, marginTop: 8 },
  recipeTimeComparison: { alignItems: 'center', flexDirection: 'row', gap: 4, marginTop: 6 },
  reward: { marginTop: 10 },
  seriesProgress: { borderRadius: 4, height: 6 },
  seriesProgressHeader: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  seriesProgressTrack: { height: 6, marginTop: 5 },
  scopeButton: { alignSelf: 'flex-start', marginBottom: 10, minHeight: 44 },
  requirementsHeading: { marginTop: 12 },
  status: { fontSize: 12, fontWeight: '700', textAlign: 'right' },
  startButton: { marginTop: 12 },
  timeLabel: { marginTop: 4 },
  unmetRequirement: { color: colors.error, fontSize: 12, lineHeight: 18, marginTop: 6 },
});
