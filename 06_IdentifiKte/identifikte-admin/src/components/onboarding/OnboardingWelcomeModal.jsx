import React from 'react';
import { useOnboarding } from '../../context/OnboardingContext';
import { X, Rocket } from 'lucide-react';

export default function OnboardingWelcomeModal() {
  const { showWelcome, startOnboarding, dismissWelcome } = useOnboarding();

  if (!showWelcome) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in duration-300">
        <div className="p-6 text-center">
          <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
            <Rocket className="w-8 h-8 text-blue-600 dark:text-blue-400" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
            ¡Bienvenido a Identifikte!
          </h2>
          <p className="text-gray-600 dark:text-gray-300 mb-6">
            Te guiaremos en la configuración inicial de tu organización. Puedes hacerlo ahora o retomarlo más tarde.
          </p>
          
          <div className="space-y-3">
            <button
              onClick={() => startOnboarding()}
              className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
            >
              Comenzar guía
            </button>
            <button
              onClick={() => dismissWelcome(false)}
              className="w-full py-3 px-4 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg font-medium transition-colors"
            >
              Ahora no
            </button>
            <button
              onClick={() => dismissWelcome(true)}
              className="w-full py-2 text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
            >
              No volver a mostrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
