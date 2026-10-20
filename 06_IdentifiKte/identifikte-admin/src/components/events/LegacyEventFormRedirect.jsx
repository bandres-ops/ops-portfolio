import { Navigate, useParams } from 'react-router-dom';

export default function LegacyEventFormRedirect() {
  const { eventId } = useParams();
  return <Navigate to={`/event/${eventId}/public-page?tab=registration`} replace />;
}
