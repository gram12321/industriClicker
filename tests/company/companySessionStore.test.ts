import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStartingGameSnapshot } from '@/game/core/stores';
import { useCompanySessionStore } from '@/game/company/companySessionStore';
import { loadCompanyGameSave, saveCompanyGameSave } from '@/game/core/persistence';
import { loadTutorialState, saveTutorialState } from '@/game/tutorial/tutorialDatabase';
import { DEFAULT_TUTORIAL_STATE } from '@/game/tutorial';

vi.mock('@/game/core/persistence', () => ({ loadCompanyGameSave: vi.fn(), saveCompanyGameSave: vi.fn() }));
vi.mock('@/game/tutorial/tutorialDatabase', () => ({ loadTutorialState: vi.fn(), saveTutorialState: vi.fn() }));
vi.mock('@/game/company/companyDatabase', () => ({ saveDeviceSession: vi.fn() }));

const profile = { id: 'profile-1', displayName: 'Player', createdAt: '', updatedAt: '' };
const company = { id: 'company-1', ownerProfileId: profile.id, displayName: 'Company', startingConditionId: 'standard' as const, createdAt: '', updatedAt: '' };

describe('company activation snapshot and tutorial', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useCompanySessionStore.setState({ selectedProfile: profile, companies: [company], activeCompany: null, error: null });
    vi.mocked(loadTutorialState).mockResolvedValue({ completedWelcome: false });
  });

  it('resets tutorial progress when an old snapshot is discarded', async () => {
    const oldSnapshot = { ...createStartingGameSnapshot(0), formatVersion: 2 };
    vi.mocked(loadCompanyGameSave).mockResolvedValue(oldSnapshot);

    expect(await useCompanySessionStore.getState().activateCompany(company.id)).toBe(true);
    expect(saveTutorialState).toHaveBeenCalledWith(company.id, DEFAULT_TUTORIAL_STATE);
    expect(loadTutorialState).not.toHaveBeenCalled();
    expect(useCompanySessionStore.getState().tutorial).toEqual(DEFAULT_TUTORIAL_STATE);
    expect(vi.mocked(saveCompanyGameSave).mock.calls[0]?.[1].formatVersion).toBe(3);
  });

  it('preserves tutorial completion for a valid current snapshot', async () => {
    vi.mocked(loadCompanyGameSave).mockResolvedValue(createStartingGameSnapshot(0));

    expect(await useCompanySessionStore.getState().activateCompany(company.id)).toBe(true);
    expect(loadTutorialState).toHaveBeenCalledWith(company.id);
    expect(saveTutorialState).not.toHaveBeenCalled();
    expect(useCompanySessionStore.getState().tutorial.completedWelcome).toBe(false);
  });
});
