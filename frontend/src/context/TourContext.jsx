import React, { createContext, useContext, useState, useCallback } from 'react';

const TourContext = createContext(null);

const SEEN_KEY = 'smunite_tour_seen';

// Central tour definition.
// `selector`        — CSS selector of the element to spotlight.
// `mobileSelector`  — used instead of `selector` on small screens.
// `route`          — if set, the tour navigates here before showing the step
//                    (used to reveal the public application form at /apply).
// `placement`      — where the tooltip sits: 'right' | 'bottom' | 'left' | 'top'.
//                     Steps without a selector are centered (welcome / farewell / public form).
export const tourSteps = [
  {
    title: "Welcome to SMUnite",
    body: "Take a quick tour to learn your way around every page. You can skip now and replay it anytime from the Tutorial button in the sidebar.",
    placement: 'center',
  },
  {
    selector: '[data-tour="sidebar-nav"]',
    mobileSelector: '[data-tour="hamburger"]',
    title: "Navigation",
    body: "Everything you need lives in this sidebar. On mobile, tap this menu to open it.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-dashboard"]',
    title: "Dashboard",
    body: "Your starting point — key stats, charts and a quick overview of partners, events and memberships at a glance.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-globalmap"]',
    title: "Global Map",
    body: "An interactive map showing all partner institutions around the world.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-partners"]',
    title: "Partners",
    body: "Manage partner institutions and track their partnership status and renewals.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-partnerhistory"]',
    title: "Partner History",
    body: "Review the renewal history and timeline for each partner institution.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-applicants"]',
    title: "Participants",
    body: "Track global mobility participants and their application status.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-events"]',
    title: "Events",
    body: "Create and manage events, with start/end dates, venues and live countdowns.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-chedactivities"]',
    title: "CHED Activities",
    body: "Track CHED-accredited internalization activities and their progress.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-memberships"]',
    title: "Memberships",
    body: "Keep tabs on organizational memberships and their expiry dates.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-docuhub"]',
    title: "DocuHub",
    body: "Central document management — upload, organize and retrieve files.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-activitylogs"]',
    title: "Activity Logs",
    body: "A full audit trail of who did what across the portal.",
    placement: 'right',
  },
  {
    selector: '[data-tour="nav-reports"]',
    title: "Reports",
    body: "Reports and analytics to summarize and export your data.",
    placement: 'right',
  },
  {
    selector: '[data-tour="notif-bell"]',
    title: "Notifications",
    body: "Stay ahead of expiring partnerships, upcoming events and pending applications. The bell shows a live count of your active alerts.",
    placement: 'bottom',
  },
  {
    selector: '[data-tour="user-info"]',
    title: "Your Account",
    body: "Your name and role appear here. Use the Logout button at the bottom of the sidebar when you are done.",
    placement: 'bottom',
  },
  {
    selector: '[data-tour="public-form-btn"]',
    route: '/events',
    title: "Public Application Form",
    body: "This button opens the public application form in a new tab. Share that link with external applicants — they can apply without a portal account. Click Next to preview the form.",
    placement: 'bottom',
    scrollIntoView: true,
  },
  {
    route: '/apply',
    title: "Public Application Form — Preview",
    body: "This is what applicants see. Share the URL of this page with anyone who needs to apply. You will be returned to the dashboard when you finish the tour.",
    placement: 'center',
  },
  {
    title: "You're all set!",
    body: "That covers every page in SMUnite. Whenever you need a refresher, click the Tutorial button at the bottom of the sidebar.",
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
    // Mark as seen immediately so the Layout auto-start effect never re-fires
    // mid-tour (e.g. when the tour navigates back from /apply to /dashboard).
    try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ }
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
