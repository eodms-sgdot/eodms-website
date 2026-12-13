import { useContext } from 'react';
import { Box, List, ListItem, ListItemButton, ListItemText, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { AppContext } from '../AppContext';
import { SUPPORT_EMAIL } from '../config/support.config';
import type { TranslationKey } from '../i18n';
import Blind from './Blind';

const sections: { title: TranslationKey; links: { label: TranslationKey; href: string }[] }[] = [
  { title: 'resourcesAlternateAccess', links: [
    { label: 'resourcesQgis', href: 'https://github.com/eodms-sgdot/eodms-website/wiki/Search-Service#using-the-search-service-in-qgis' },
    { label: 'resourcesStac', href: 'https://browser.moregeo.it/external/www.eodms-sgdot.nrcan-rncan.gc.ca/search' },
    { label: 'resourcesCli', href: 'https://github.com/eodms-sgdot/eodms-cli' },
  ] },
  { title: 'resourcesData', links: [
    { label: 'resourcesFloods', href: 'https://data.eodms-sgdot.nrcan-rncan.gc.ca/public/EGS/' },
    { label: 'resourcesGeoca', href: 'https://geo.ca' },
  ] },
  { title: 'resourcesTools', links: [
    { label: 'resourcesNotebooks', href: 'https://github.com/eodms-sgdot/radarsat-notebooks' },
  ] },
  { title: 'resourcesHelp', links: [
    { label: 'resourcesVideoGuide', href: 'https://github.com/eodms-sgdot/eodms-website/wiki/Help-Videos-%E2%80%90-Vid%C3%A9os-d%E2%80%99aide' },
    { label: 'resourcesWiki', href: 'https://github.com/eodms-sgdot/eodms-website/wiki' },
    { label: 'resourcesCommercial', href: 'https://github.com/eodms-sgdot/eodms-website/wiki/NMSO4EO' },
    { label: 'resourcesRcm', href: 'https://www.asc-csa.gc.ca/eng/satellites/radarsat/access-to-data/how-to-become-a-user.asp' },
  ] },
  { title: 'resourcesSar', links: [
    { label: 'resourcesSarMethods', href: 'https://eodms-sgdot.nrcan-rncan.gc.ca/EODMS_ST_Method_Definition_v3.5.pdf' },
  ] },
];

export default function ResourcesPanel({ open, onClose, onOpenFeedback }: {
  open: boolean;
  onClose: () => void;
  onOpenFeedback: () => void;
}) {
  const { t, language } = useContext(AppContext)!;

  return (
    <Blind open={open} onClose={onClose} align="right" width={420} ariaLabelledBy="resources-title">
      <Box component="nav" id="resources-panel" aria-labelledby="resources-title" sx={{ px: 2, pt: 2, pb: 1 }}>
        <Typography id="resources-title" variant="h6" color="primary" gutterBottom>{t('resources')}</Typography>
        {sections.map(section => (
          <Box component="section" key={section.title} aria-labelledby={section.title} sx={{ mb: 1 }}>
            <Typography id={section.title} component="h2" variant="subtitle2" color="primary"
              sx={{
                display: 'flex', alignItems: 'center', gap: 1, fontWeight: 700,
                '&::after': { content: '""', flex: 1, borderTop: 1, borderColor: 'divider' },
              }}>
              {t(section.title)}
            </Typography>
            <List dense disablePadding>
              {section.links.map(link => (
                <ListItem key={link.label} disablePadding>
                  <ListItemButton component="a" href={link.href} target="_blank" rel="noopener noreferrer"
                    aria-label={`${t(link.label)} (${t('resourcesNewTab')})`} onClick={onClose} sx={{ px: 1, gap: 1 }}>
                    <ListItemText primary={t(link.label)} />
                    <OpenInNewIcon fontSize="small" sx={{ flexShrink: 0 }} aria-hidden="true" />
                  </ListItemButton>
                </ListItem>
              ))}
              {section.title === 'resourcesData' && (
                <ListItem disablePadding>
                  <ListItemButton component="a"
                    href={`https://eodms-sgdot.nrcan-rncan.gc.ca/site/napl-pna.html?lang=${language}`}
                    target="_blank" rel="noopener noreferrer"
                    aria-label={`${t('naplTitle')} — ${t('naplWelcomeTitle')} (${t('resourcesNewTab')})`}
                    onClick={onClose} sx={{ px: 1, gap: 1 }}>
                    <ListItemText primary={`${t('naplTitle')} — ${t('naplWelcomeTitle')}`} />
                    <OpenInNewIcon fontSize="small" sx={{ flexShrink: 0 }} aria-hidden="true" />
                  </ListItemButton>
                </ListItem>
              )}
              {section.title === 'resourcesHelp' && (
                <>
                  <ListItem disablePadding>
                    <ListItemButton component="a" href={`mailto:${SUPPORT_EMAIL}`} onClick={onClose} sx={{ px: 1 }}>
                      <ListItemText primary={t('resourcesContact')} />
                    </ListItemButton>
                  </ListItem>
                  <ListItem disablePadding>
                    <ListItemButton component="button" type="button" aria-haspopup="dialog" onClick={onOpenFeedback} sx={{ px: 1, flex: 1 }}>
                      <ListItemText primary={t('feedback')} />
                    </ListItemButton>
                  </ListItem>
                </>
              )}
            </List>
          </Box>
        ))}
      </Box>
    </Blind>
  );
}
