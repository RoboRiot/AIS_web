import {
  PrivatePage,
  privateProps,
} from "../../components/preArrival/PrivatePage";
import SiteCheck from "../../components/preArrival/SiteCheck";
export function getServerSideProps(context) {
  return privateProps(context);
}
export default function PreArrival({ preview }) {
  return (
    <PrivatePage preview={preview}>
      <SiteCheck />
    </PrivatePage>
  );
}
