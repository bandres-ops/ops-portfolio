import { useEffect } from 'react';
import { useState } from 'react';
import api from '../../services/api';
import { useMemo } from 'react';
export function useScannerParticipant({ eventId }) {
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formSchema, setFormSchema] = useState(null);
  const [undoConfirmOpen, setUndoConfirmOpen] = useState(false);
  const [showMedicalInfo, setShowMedicalInfo] = useState(false);
  const maskEmail = (email) => {
    if (!email) return '';
    const [localPart, domain] = email.split('@');
    if (!localPart || !domain) return email;
    if (localPart.length <= 1) return `*@${domain}`;
    return `${localPart[0]}${'*'.repeat(localPart.length - 1)}@${domain}`;
  };
  const maskDNI = (dni) => {
    if (!dni) return '';
    const str = String(dni);
    if (str.length <= 4) return '****';
    return `***${str.slice(-4)}`;
  };
  const [eventData, setEventData] = useState(null);
  useEffect(() => {
    api
      .get(`/api/events/${eventId}`)
      .then((res) => setEventData(res.data.data))
      .catch((err) => console.error('Error fetching event data:', err));

    api
      .get(`/api/events/${eventId}/form-schema`)
      .then((res) => setFormSchema(res.data.data))
      .catch((err) => console.error('Error fetching form schema:', err));
  }, [eventId]);
  const handleMedicalReveal = async () => {
    if (!selectedParticipant) return;
    try {
      await api.post(`/api/events/${eventId}/scanner/${selectedParticipant.id}/audit-medical`);
    } catch (err) {
      console.error('Error logging medical info access:', err);
    } finally {
      setShowMedicalInfo(true);
    }
  };
  const openParticipantModal = (participant) => {
    setSelectedParticipant(participant);
    setShowMedicalInfo(false);
    setIsModalOpen(true);
  };
  const mappedCustomFields = useMemo(() => {
    if (!selectedParticipant || !selectedParticipant.additional_data || !formSchema) return [];
    const fields = [];
    const addData = selectedParticipant.additional_data;

    const schema = formSchema.registrationFormSchema || formSchema;

    const normalize = (str) =>
      str
        ? str
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
        : '';
    const allowedKeywords = ['contacto', 'emergencia', 'alergia', 'medicacion', 'medica', 'medico', 'dni'];

    const processField = (field) => {
      const normLabel = normalize(field.label);
      const isAllowed = allowedKeywords.some((kw) => normLabel.includes(kw));

      if (!isAllowed) return;

      if (addData[field.key] !== undefined && addData[field.key] !== null) {
        let displayValue = addData[field.key];

        if (normLabel.includes('dni') || normLabel.includes('documento')) {
          displayValue = maskDNI(displayValue);
        }

        fields.push({
          label: field.label,
          value: displayValue,
          type: field.type,
          price: null,
        });
      }
    };

    if (schema.sections) {
      schema.sections.forEach((section) => {
        section.fields?.forEach(processField);
      });
    } else if (schema.fields) {
      schema.fields.forEach(processField);
    }

    return fields;
  }, [selectedParticipant, formSchema]);
  return {
    selectedParticipant,
    isModalOpen,
    setIsModalOpen,
    formSchema,
    setFormSchema,
    undoConfirmOpen,
    setUndoConfirmOpen,
    showMedicalInfo,
    maskEmail,
    eventData,
    setEventData,
    handleMedicalReveal,
    openParticipantModal,
    mappedCustomFields,
  };
}
