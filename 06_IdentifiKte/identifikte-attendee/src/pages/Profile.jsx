import { useState, useEffect } from 'react';
import { User, Settings, Shield, Clock, Sliders, HardDrive, LogOut, ChevronRight, ChevronLeft, Save, Trash2, Download, Smartphone, Bell, Globe, Search, X, QrCode, Receipt, Calendar } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import api from '../services/api';
import { useProfileData } from '../hooks/useProfileData';
import { useState, useEffect } from 'react';
import { User, Settings, Shield, Clock, Sliders, HardDrive, LogOut, ChevronRight, ChevronLeft, Save, Trash2, Download, Smartphone, Bell, Globe, Search, X, QrCode, Receipt, Calendar } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import api from '../services/api';
import { useProfileData } from '../hooks/useProfileData';
import { getErrorMessage } from '../utils/errorHandler';
import { EmptyState } from '../components/ui/EmptyState';
        </div>
      )}

      {activeSection === 'history' && (
        <div className="pb-8">
          {renderHeader('Mis Eventos')}
          
          <div className="mb-4 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" size={20} />
            <input 
              type="text"
              placeholder="Buscar evento..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              className="w-full bg-surface-elevated border border-border-default rounded-xl pl-10 pr-4 py-2.5 text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-brand-primary"
            />
          </div>

          <div className="flex overflow-x-auto gap-2 pb-4 mb-2 scrollbar-hide -mx-6 px-6">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'upcoming', label: 'PrÃ³ximos' },
              { id: 'pending', label: 'Pendientes' },
              { id: 'used', label: 'Usados' },
              { id: 'past', label: 'Pasados' },
              { id: 'cancelled', label: 'Cancelados' }
            ].map(filter => (
              <button
                key={filter.id}
                onClick={() => setHistoryFilter(filter.id)}
                className={`whitespace-nowrap px-4 py-1.5 rounded-full text-sm font-bold transition-colors ${
                  historyFilter === filter.id 
                    ? 'bg-brand-primary text-[#0a0a0a]' 
                    : 'bg-surface-elevated text-text-secondary hover:text-text-primary'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
          
          <div className="space-y-3">
            {categorizedHistory.length === 0 ? (
              <div className="mt-8"><EmptyState icon={Calendar} title="Sin eventos" message="Aún no has asistido a ningún evento." /></div>
            ) : (
              categorizedHistory.map(item => {
                const isUpcoming = item._status === 'upcoming';
                const isCancelled = item._status === 'cancelled';
                const isPast = item._status === 'past';
                const isUsed = item._status === 'used';
                const isPending = item._status === 'pending';
                
                return (
                  <button 
                    key={item.id} 
                    onClick={() => setSelectedReceipt(item)}
                    className="w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded-2xl block"
                  >
                    <Card className={`p-4 transition-all hover:border-brand-primary/50 relative overflow-hidden ${
                      isCancelled ? 'opacity-60 grayscale' : isPast ? 'opacity-80' : ''
                    }`}>
                      {isUpcoming && <div className="absolute top-0 left-0 w-1 h-full bg-brand-primary" />}
                      {isPending && <div className="absolute top-0 left-0 w-1 h-full bg-semantic-warning" />}
                      <div className="flex justify-between items-start mb-2">
                        <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          isUpcoming ? 'bg-brand-primary/20 text-brand-primary' :
                          isPending ? 'bg-semantic-warning/20 text-semantic-warning-dark' :
                          isUsed ? 'bg-brand-secondary/20 text-brand-secondary' :
                          isCancelled ? 'bg-semantic-error/20 text-semantic-error' :
                          'bg-text-tertiary/20 text-text-secondary'
                        }`}>
                          {isUpcoming ? 'Activo' : isPending ? 'Pago Pendiente' : isUsed ? 'Usado' : isCancelled ? 'Cancelado/Rechazado' : 'Finalizado'}
                        </span>
                        <span className="text-xs text-text-tertiary font-mono">{new Date(item.created_at).toLocaleDateString()}</span>
                      </div>
                      <h4 className="font-bold text-lg leading-tight mb-1 text-text-primary">{item.event_name}</h4>
                      <p className="text-sm text-text-secondary line-clamp-1">{item.location || 'UbicaciÃ³n'}</p>
                      <div className="mt-3 flex justify-between items-center">
                        <span className="font-bold text-sm text-text-primary">${Number(item.ticket_price || 0).toLocaleString()}</span>
                        <div className="flex items-center gap-1 text-brand-primary text-xs font-bold bg-brand-primary/10 px-2 py-1 rounded-lg">
                          <Receipt size={14} /> Ver Recibo
                        </div>
                      </div>
                    </Card>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}

      {selectedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-surface-base text-text-primary rounded-[2rem] p-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200 border border-border-default">
            <button 
              onClick={() => setSelectedReceipt(null)}
              className="absolute top-4 right-4 p-2 text-text-secondary hover:text-text-primary bg-surface-elevated rounded-full transition-colors z-20 outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <X size={20} />
            </button>
            <div className="text-center mt-4 mb-6">
              <div className="w-12 h-12 bg-brand-primary/10 text-brand-primary rounded-full flex items-center justify-center mx-auto mb-3">
                <Receipt size={24} />
              </div>
              <h2 className="text-xl font-black">{selectedReceipt.event_name}</h2>
              <p className="text-sm text-text-secondary mt-1 uppercase tracking-wider">{selectedReceipt._status === 'upcoming' ? 'COMPROBANTE ACTIVO' : 'COMPROBANTE HISTÃRICO'}</p>
            </div>
            
            <div className="bg-surface-elevated rounded-2xl p-4 space-y-3 mb-6">
              <div className="flex justify-between items-center border-b border-border-default pb-3">
                <span className="text-sm text-text-secondary">Fecha de Compra</span>
                <span className="text-sm font-bold">{new Date(selectedReceipt.created_at).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between items-center border-b border-border-default pb-3">
                <span className="text-sm text-text-secondary">Estado Pago</span>
                <span className="text-sm font-bold uppercase">{selectedReceipt.payment_status}</span>
              </div>
              <div className="flex justify-between items-center border-b border-border-default pb-3">
                <span className="text-sm text-text-secondary">Tipo de Ticket</span>
                <span className="text-sm font-bold">{selectedReceipt.ticket_type}</span>
              </div>
              <div className="flex justify-between items-center pt-1">
                <span className="text-sm text-text-secondary">Total Pagado</span>
                <span className="text-lg font-black text-brand-primary">${Number(selectedReceipt.ticket_price || 0).toLocaleString()}</span>
              </div>
            </div>

            {selectedReceipt._status === 'upcoming' && (
              <p className="text-center text-sm text-text-secondary mb-6 px-4">
                Para ingresar al evento, debes presentar el CÃ³digo QR desde tus Entradas.
              </p>
            )}

            <button
              onClick={() => setSelectedReceipt(null)}
              className="w-full py-3 bg-surface-elevated hover:bg-border-default text-text-primary rounded-xl font-bold text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              Cerrar Comprobante
            </button>
          </div>
        </div>
      )}

      {activeSection === 'account' && (
        <div className="pb-8">
          {renderHeader('GestiÃ³n de Cuenta')}
          <div className="space-y-4">
            <Card className="p-5">
              <h3 className="font-bold mb-2">Exportar mis datos</h3>
              <p className="text-sm text-text-secondary mb-4">Descarga un archivo JSON con toda tu informaciÃ³n personal y registro de compras.</p>
              <Button onClick={handleExportData} icon={Download} variant="outline" className="w-full" isLoading={saving}>Exportar Datos</Button>
            </Card>
            
            <Card className="p-5 border-semantic-error/30 bg-semantic-error/5">
              <h3 className="font-bold text-semantic-error mb-2">Zona de Peligro</h3>
              <p className="text-sm text-text-secondary mb-4">Eliminar tu cuenta es irreversible. Tus compras pasadas serÃ¡n anonimizadas.</p>
              <Button onClick={handleDeleteAccount} icon={Trash2} variant="danger" className="w-full" isLoading={saving}>Eliminar Cuenta</Button>
            </Card>
          </div>
        </div>
      )}
    </MobileShell>
  );
}




