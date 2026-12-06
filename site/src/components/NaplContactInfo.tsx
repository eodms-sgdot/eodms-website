import { Box, Link, Typography } from "@mui/material";
import { AppContext } from "../AppContext";
import { useContext } from "react";

export default function NaplContactInfo() {
  const { language, t } = useContext(AppContext)!;

  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 1, rowGap: 0.5 }}>
      <Typography variant="body2" component="address" sx={{ fontStyle: "normal", overflowWrap: "anywhere" }}>
        <Link href="tel:+16139954560">613-995-4560</Link>
        {" / "}
        <Link href="tel:+18002306275">1-800-230-6275</Link>
        <br />
        {`${t("naplContactOr")} `}
        <Link href="mailto:napl-pna@nrcan-rncan.gc.ca">napl-pna@nrcan-rncan.gc.ca</Link>
      </Typography>
      <Typography variant="body2" component="div">
        <Link href={language === "fr"
          ? "https://ressources-naturelles.canada.ca/carte-outils-publications/imagerie-satellitaire-donnees-elevation-photos-aeriennes/photographies-aeriennes/phototheque-nationale-lair"
          : "https://natural-resources.canada.ca/maps-tools-publications/satellite-elevation-air-photos/air-photos-library/national-air-photo-library"}
          target="_blank" rel="noopener noreferrer">{t("naplLearnMore")}</Link>
        {" / "}
        <Link href="https://www.eodms-sgdot.nrcan-rncan.gc.ca/napl_price_list_bilingue_2025.pdf"
          target="_blank" rel="noopener noreferrer">{t("naplPriceList")}</Link>
      </Typography>
    </Box>
  );
}