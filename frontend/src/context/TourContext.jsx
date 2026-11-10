import React, { createContext, useContext, useState, useCallback } from 'react';

const TourContext = createContext(null);

const SEEN_KEY = 'smunite_tour_seen';

// Central tour definition.
// `selector`        — CSS selector of the element to spotlight.
// `mobileSelector`  — used instead of `selector` on small screens.
// `placement`      — where the tooltip sits: 'right' | 'bottom' | 'left' | 'top'.
//                     Steps without a selector are centered (welcome / farewell).
export const tourSteps = [
  {
    title: 'Welcome to SMUnite 👋',
    body:
      "Take a quick tour to learn your way around — it only takes a few seconds. " +
      "You can skip now and replay it anytime from the Tutorial button in the sidebar.",
    placement: 'center',
  },
  {
    selector: '[data-tour="sidebar-nav"]',
    mobileSelector: '[data-tour="hamburger"]',
    title: 'Navigation',
    body:
      'Everything you need lives here — Dashboard, Partners, Events, Memberships, Reports and more. ' +
      'On mobile, tap this menu to open the navigation.',
    placement: 'right',
  },
  {
    selector: '[data-tour="partners-nav"]',
    title: 'Partners',
    body:
      'Manage partner institutions and track their partnership status and renewals from here.',
    placement: 'right',
  },
  {
    selector: '[data-tour="notif-bell"]',
    title: 'Notifications',
    body:
      'Stay ahead of expiring partnerships, upcoming events and pending applications. ' +
      'The bell shows a live count of your active alerts.',
    placement: 'bottom',
  },
  {
    selector: '[data-tour="user-info"]',
    title: 'Your Account',
    body:
      'Your name and role appear here. Use the Logout button at the bottom of the sidebar when you’re done.',
    placement: 'bottom',
  },
  {
    title: "You’re all set! 🎉",
    body:
      'That’s the gist of SMUnite. Whenever you need a refresher, click the Tutorial button at the bottom of the sidebar.',
    placement: 'center',
  },
];

export const TourProvider = ({ children }) => {
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const markSeen = useCallback(() => {
    try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ }
  }, []);

  const startTour = useCallback(() => {
    setStepIndex(0);
    setIsTourOpen(true);
  }, []);

  const closeTour = useCallback(() => {
    setIsTourOpen(false);
    markSeen();
  }, [markSeen]);

  const nextStep = useCallback(() => {
    setStepIndex((i) => {
      if (i >= tourSteps.length - 1) {
        setIsTourOpen(false);
        markSeen();
        return i;
      }
      return i + 1;
    });
  }, [markSeen]);

  const prevStep = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  return (
    <TourContext.Provider
      value={{
        isTourOpen,
        stepIndex,
        totalSteps: tourSteps.length,
        startTour,
        closeTour,
        nextStep,
        prevStep,
      }}
    >
      {children}
    </TourContext.Provider>
  );
};

export const useTour = () => useContext(TourContext);
