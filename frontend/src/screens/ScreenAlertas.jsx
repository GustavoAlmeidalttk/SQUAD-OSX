import AlertsView from "../components/AlertsView";

export default function ScreenAlertas({ focusAlertId, onConsumeFocus, assistant }) {
  return <AlertsView focusAlertId={focusAlertId} onConsumeFocus={onConsumeFocus} assistant={assistant} />;
}
