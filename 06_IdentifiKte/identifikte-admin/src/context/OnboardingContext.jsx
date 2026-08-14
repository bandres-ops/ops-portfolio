import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import api from '../services/api';

const OnboardingContext = createContext(null);

export function OnboardingProvider({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [state, setState] = useState({
    isActive: false,
    showWelcome: false,
    currentStep: 0,
    completedSteps: [],
    dismissed: false,
    initialized: false,
  });

  const shouldShowOnboarding = user && (user.role === 'admin' || user.role === 'owner');

  useEffect(() => {
    if (!shouldShowOnboarding) return;
    if (!user.onboardingState) return;
    
    // We avoid re-initializing if we already did in this session,
    // to prevent jitter, but if it's the first time, load it up.
    if (state.initialized) return;
    
    const obState = user.onboardingState;
    const isDismissed = obState.dismissed || obState.dontShowAgain;
    const hasStarted = !!obState.startedAt;
    
    const canShowOnboarding = user.termsAccepted === true;
    
    setState(prev => ({
      ...prev,
      isActive: canShowOnboarding && hasStarted && !isDismissed && (!obState.completedAt),
      showWelcome: canShowOnboarding && !hasStarted && !isDismissed,
      currentStep: obState.currentStep || 1,
      completedSteps: obState.completedSteps || [],
      dismissed: isDismissed,
      initialized: true,
    }));
  }, [user, shouldShowOnboarding, state.initialized]);

  // Check conditions automatically
  useEffect(() => {
    if (!state.isActive) return;
    
    // Check Step 1: Branding
    if (state.currentStep === 1 && user.organization && user.organization.branding) {
      markStepComplete(1);
    }
    // Check Step 2: Plan
    if (state.currentStep === 2 && user.orgPlanName) {
      markStepComplete(2);
    }
  }, [state.isActive, state.currentStep, user]);

  const syncState = async (updates) => {
    try {
      await api.patch('/api/auth/onboarding', updates);
    } catch (err) {
      console.error('Failed to sync onboarding state', err);
    }
  };

  const startOnboarding = useCallback(async () => {
    setState(prev => ({ ...prev, showWelcome: false, isActive: true, currentStep: 1 }));
    await syncState({ markAsStarted: true, currentStep: 1 });
  }, []);

  const dismissWelcome = useCallback(async (dontShowAgain = false) => {
    setState(prev => ({ ...prev, showWelcome: false, isActive: false, dismissed: dontShowAgain }));
    await syncState({ dismissed: dontShowAgain, dontShowAgain });
  }, []);

  const dismissOnboarding = useCallback(async () => {
    setState(prev => ({ ...prev, isActive: false, dismissed: true }));
    await syncState({ dismissed: true, dontShowAgain: true });
  }, []);

  const pauseOnboarding = useCallback(async () => {
    setState(prev => ({ ...prev, isActive: false }));
    await syncState({ currentStep: state.currentStep });
  }, [state.currentStep]);

  const resumeOnboarding = useCallback(async () => {
    setState(prev => ({ ...prev, isActive: true, dismissed: false }));
    await syncState({ dismissed: false, dontShowAgain: false });
  }, []);

  const goToStep = useCallback(async (step) => {
    setState(prev => ({ ...prev, currentStep: step }));
    await syncState({ currentStep: step });
  }, []);

  const markStepComplete = useCallback(async (step) => {
    setState(prev => {
      if (prev.completedSteps.includes(step)) return prev;
      const nextCompleted = [...prev.completedSteps, step];
      syncState({ completedSteps: nextCompleted });
      return { ...prev, completedSteps: nextCompleted };
    });
  }, []);

  const nextStep = useCallback(async () => {
    if (state.currentStep < 7) {
      await goToStep(state.currentStep + 1);
    } else {
      await dismissOnboarding();
      await syncState({ markAsCompleted: true });
    }
  }, [state.currentStep, goToStep, dismissOnboarding]);

  const prevStep = useCallback(async () => {
    if (state.currentStep > 1) {
      await goToStep(state.currentStep - 1);
    }
  }, [state.currentStep, goToStep]);

  const contextValue = useMemo(() => ({
    ...state,
    startOnboarding,
    dismissWelcome,
    dismissOnboarding,
    pauseOnboarding,
    resumeOnboarding,
    goToStep,
    markStepComplete,
    nextStep,
    prevStep
  }), [state, startOnboarding, dismissWelcome, dismissOnboarding, pauseOnboarding, resumeOnboarding, goToStep, markStepComplete, nextStep, prevStep]);

  return (
    <OnboardingContext.Provider value={contextValue}>
      {children}
    </OnboardingContext.Provider>
  );
}

export const useOnboarding = () => useContext(OnboardingContext);
