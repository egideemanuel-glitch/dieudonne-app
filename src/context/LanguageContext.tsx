import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { LANGUAGE_REGISTRY, type AppLanguage } from '../types/models';

export type TranslationKey =
  | 'nav.video'
  | 'nav.shorts'
  | 'nav.social'
  | 'nav.live'
  | 'nav.chat'
  | 'nav.ads'
  | 'nav.creator'
  | 'nav.admin'
  | 'nav.profile'
  | 'nav.more'
  | 'action.signIn'
  | 'action.signOut'
  | 'action.search'
  | 'action.assistant'
  | 'action.notifications'
  | 'action.upload'
  | 'action.report'
  | 'action.apply'
  | 'action.cancel'
  | 'action.save'
  | 'action.delete'
  | 'action.close'
  | 'action.back'
  | 'action.share'
  | 'action.like'
  | 'action.follow'
  | 'action.following'
  | 'action.subscribe'
  | 'action.subscribed'
  | 'action.dismiss'
  | 'action.continue'
  | 'action.lightMode'
  | 'action.darkMode'
  | 'action.changeLanguage'
  | 'home.searchPlaceholder'
  | 'home.tagline'
  | 'onboarding.title'
  | 'onboarding.subtitle'
  | 'onboarding.continue'
  | 'onboarding.changeLater'
  | 'onboarding.rtlBadge'
  | 'player.play'
  | 'player.pause'
  | 'player.mute'
  | 'player.unmute'
  | 'player.volume'
  | 'player.captions'
  | 'player.captionsOn'
  | 'player.captionsOff'
  | 'player.quality'
  | 'player.autoQuality'
  | 'player.dataSaver'
  | 'player.fullscreen'
  | 'player.exitFullscreen'
  | 'player.buffering'
  | 'player.preview'
  | 'player.upNext'
  | 'player.backToVideos'
  | 'player.comments'
  | 'player.noVideos'
  | 'player.noVideosHint'
  | 'player.views'
  | 'player.aiPicks'
  | 'player.picking'
  | 'player.recommendedTitle'
  | 'player.loadShowcase'
  | 'player.subtitle'
  | 'player.searchVideos'
  | 'player.moreVideosHint'
  | 'shorts.title'
  | 'shorts.newShort'
  | 'shorts.createShort'
  | 'shorts.empty'
  | 'shorts.originalAudio'
  | 'shorts.previous'
  | 'shorts.next'
  | 'shorts.fitScreen'
  | 'shorts.fillScreen'
  | 'auth.subtitle'
  | 'auth.google'
  | 'auth.emailTab'
  | 'auth.phoneTab'
  | 'auth.forgot'
  | 'auth.sendOtp'
  | 'auth.verifyOtp'
  | 'stories.title'
  | 'stories.add'
  | 'live.title'
  | 'live.goLive'
  | 'live.endStream'
  | 'live.noStreams'
  | 'creator.title'
  | 'creator.subtitle'
  | 'creator.monetization'
  | 'creator.overview'
  | 'creator.content'
  | 'creator.payouts'
  | 'creator.eligibility'
  | 'admin.title'
  | 'admin.subtitle'
  | 'admin.privacyNote'
  | 'privacy.title'
  | 'privacy.deleteAccount'
  | 'profile.signInTitle'
  | 'profile.signInSubtitle'
  | 'profile.editProfile'
  | 'profile.myContent'
  | 'profile.friends'
  | 'profile.subscribers'
  | 'profile.followers'
  | 'profile.videos'
  | 'profile.posts'
  | 'profile.markAllRead'
  | 'profile.noNotifications'
  | 'profile.noFriends'
  | 'profile.languageHeading'
  | 'profile.savedLanguage'
  | 'profile.settingsTab'
  | 'ai.title'
  | 'ai.placeholder'
  | 'ads.title'
  | 'ads.subtitle'
  | 'ads.sponsored'
  | 'support.title';

type Dict = Record<TranslationKey, string>;

const EN: Dict = {
  'nav.video': 'Video',
  'nav.shorts': 'Shorts',
  'nav.social': 'Social',
  'nav.live': 'Live',
  'nav.chat': 'Chat',
  'nav.ads': 'Ads',
  'nav.creator': 'Studio',
  'nav.admin': 'Admin',
  'nav.profile': 'Profile',
  'nav.more': 'More',
  'action.signIn': 'Sign In',
  'action.signOut': 'Sign Out',
  'action.search': 'Search',
  'action.assistant': 'AI Assistant',
  'action.notifications': 'Notifications',
  'action.upload': 'Upload',
  'action.report': 'Report',
  'action.apply': 'Apply',
  'action.cancel': 'Cancel',
  'action.save': 'Save',
  'action.delete': 'Delete',
  'action.close': 'Close',
  'action.back': 'Back',
  'action.share': 'Share',
  'action.like': 'Like',
  'action.follow': 'Follow',
  'action.following': 'Following',
  'action.subscribe': 'Subscribe',
  'action.subscribed': 'Subscribed',
  'action.dismiss': 'Dismiss',
  'action.continue': 'Continue',
  'action.lightMode': 'Light',
  'action.darkMode': 'Dark',
  'action.changeLanguage': 'Change language',
  'home.searchPlaceholder': 'Search videos, shorts, posts, creators...',
  'home.tagline': 'Video · Chat · Social · Shorts',
  'onboarding.title': 'Choose your language',
  'onboarding.subtitle': 'DIEUDONNE translates menus, buttons, notifications, and settings to your preferred language.',
  'onboarding.continue': 'Continue to DIEUDONNE',
  'onboarding.changeLater': 'You can change your language anytime in Settings.',
  'onboarding.rtlBadge': 'RTL',
  'player.play': 'Play',
  'player.pause': 'Pause',
  'player.mute': 'Mute',
  'player.unmute': 'Unmute',
  'player.volume': 'Volume',
  'player.captions': 'Captions',
  'player.captionsOn': 'Captions on',
  'player.captionsOff': 'Captions off',
  'player.quality': 'Quality',
  'player.autoQuality': 'Auto (Adaptive)',
  'player.dataSaver': '360p (Data Saver)',
  'player.fullscreen': 'Fullscreen',
  'player.exitFullscreen': 'Exit fullscreen',
  'player.buffering': 'Buffering video...',
  'player.preview': 'HD Preview',
  'player.upNext': 'Up next',
  'player.backToVideos': 'Back to Videos',
  'player.comments': 'Comments',
  'player.noVideos': 'No videos yet',
  'player.noVideosHint': 'Upload your first video or load the starter showcase to explore Video, Shorts, and Social right away.',
  'player.views': 'views',
  'player.aiPicks': 'AI Picks',
  'player.picking': 'Picking...',
  'player.recommendedTitle': 'Recommended for you',
  'player.loadShowcase': 'Load Starter Showcase',
  'player.subtitle': 'Long-form stories, documentaries, and tutorials from creators on DIEUDONNE.',
  'player.searchVideos': 'Search videos',
  'player.moreVideosHint': 'More videos will appear as creators upload.',
  'shorts.title': 'Shorts',
  'shorts.newShort': 'New Short',
  'shorts.createShort': 'Create Short',
  'shorts.empty': 'No vertical shorts yet. Post your first clip or load the starter showcase.',
  'shorts.originalAudio': 'Original audio',
  'shorts.previous': 'Previous short',
  'shorts.next': 'Next short',
  'shorts.fitScreen': 'Fit frame',
  'shorts.fillScreen': 'Fill frame',
  'auth.subtitle': 'One DIEUDONNE account connects Video, Shorts, Social, Live, Chat, Ads, and Creator Studio.',
  'auth.google': 'Continue with Google',
  'auth.emailTab': 'Email',
  'auth.phoneTab': 'Phone OTP',
  'auth.forgot': 'Forgot password?',
  'auth.sendOtp': 'Send OTP Code',
  'auth.verifyOtp': 'Verify & Sign In',
  'stories.title': 'Stories',
  'stories.add': 'Add Story',
  'live.title': 'Live Streams',
  'live.goLive': 'Go Live',
  'live.endStream': 'End Stream',
  'live.noStreams': 'No live streams right now. Start the first broadcast.',
  'creator.title': 'Creator Studio',
  'creator.subtitle': 'Real performance analytics, content management, and transparent monetization.',
  'creator.monetization': 'Monetization',
  'creator.overview': 'Overview',
  'creator.content': 'Content',
  'creator.payouts': 'Payouts',
  'creator.eligibility': 'Eligibility Checklist',
  'admin.title': 'Super Admin Dashboard',
  'admin.subtitle': 'Owner-controlled governance, moderation, monetization approvals, ads, and audit logs.',
  'admin.privacyNote': 'Private direct and group messages are strictly excluded from administrator access by database security rules.',
  'privacy.title': 'Privacy & Security Controls',
  'privacy.deleteAccount': 'Delete My Account',
  'profile.signInTitle': 'Your DIEUDONNE Profile',
  'profile.signInSubtitle': 'Sign in once to manage your videos, shorts, friends, messages, and notifications in one place.',
  'profile.editProfile': 'Edit Profile',
  'profile.myContent': 'My Content',
  'profile.friends': 'Friends',
  'profile.subscribers': 'subscribers',
  'profile.followers': 'followers',
  'profile.videos': 'videos',
  'profile.posts': 'Posts',
  'profile.markAllRead': 'Mark all read',
  'profile.noNotifications': 'No notifications yet.',
  'profile.noFriends': 'No friends connected yet. Visit Social to discover people on DIEUDONNE.',
  'profile.languageHeading': 'Language & Region',
  'profile.savedLanguage': 'Language saved to your account.',
  'profile.settingsTab': 'Privacy & Settings',
  'ai.title': 'DIEUDONNE AI Assistant',
  'ai.placeholder': 'Ask for video ideas, captions, monetization help, or translations...',
  'ads.title': 'Advertising Manager',
  'ads.subtitle': 'Create transparent sponsored posts and video ads with real impression and click analytics.',
  'ads.sponsored': 'Sponsored',
  'support.title': 'Help & Support',
};

const RW: Dict = {
  'nav.video': 'Videwo',
  'nav.shorts': 'Shorts',
  'nav.social': 'Imbuga',
  'nav.live': 'Live',
  'nav.chat': 'Ibiganiro',
  'nav.ads': 'Kwamamaza',
  'nav.creator': 'Sitidiyo',
  'nav.admin': 'Ubuyobozi',
  'nav.profile': 'Umwirondoro',
  'nav.more': 'Ibindi',
  'action.signIn': 'Injira',
  'action.signOut': 'Sohoka',
  'action.search': 'Shakisha',
  'action.assistant': 'Umutoza AI',
  'action.notifications': 'Ibimenyetso',
  'action.upload': 'Ohereza',
  'action.report': 'Menyesha',
  'action.apply': 'Saba',
  'action.cancel': 'Hagarika',
  'action.save': 'Bika',
  'action.delete': 'Siba',
  'action.close': 'Funga',
  'action.back': 'Subira inyuma',
  'action.share': 'Sangiza',
  'action.like': 'Kunda',
  'action.follow': 'Kurikira',
  'action.following': 'Urikurikira',
  'action.subscribe': 'Iyandikishe',
  'action.subscribed': 'Wiyandikishije',
  'action.dismiss': 'Kuraho',
  'action.continue': 'Komeza',
  'action.lightMode': 'Umucyo',
  'action.darkMode': 'Umwijima',
  'action.changeLanguage': 'Hindura ururimi',
  'home.searchPlaceholder': 'Shakisha videwo, shorts, inkuru, abahanzi...',
  'home.tagline': 'Videwo · Ibiganiro · Imbuga · Shorts',
  'onboarding.title': 'Hitamo ururimi rwawe',
  'onboarding.subtitle': 'DIEUDONNE ihindura menu, buto, ibimenyetso n’igenamiterere mu rurimi wahisemo.',
  'onboarding.continue': 'Komeza muri DIEUDONNE',
  'onboarding.changeLater': 'Ushobora guhindura ururimi igihe icyo ari cyo cyose mu igenamiterere.',
  'onboarding.rtlBadge': 'RTL',
  'player.play': 'Kina',
  'player.pause': 'Hagarika',
  'player.mute': 'Cecekesha',
  'player.unmute': 'Fungura ijwi',
  'player.volume': 'Ijwi',
  'player.captions': 'Inyandiko',
  'player.captionsOn': 'Inyandiko zirimo',
  'player.captionsOff': 'Inyandiko zifunzwe',
  'player.quality': 'Ubuziranenge',
  'player.autoQuality': 'Bwikora (Auto)',
  'player.dataSaver': '360p (Kuzigama)',
  'player.fullscreen': 'Ekrani yose',
  'player.exitFullscreen': 'Sohoka muri ekrani yose',
  'player.buffering': 'Birimo gufungura videwo...',
  'player.preview': 'Igerageza HD',
  'player.upNext': 'Ibikurikira',
  'player.backToVideos': 'Subira kuri Videwo',
  'player.comments': 'Ibitekerezo',
  'player.noVideos': 'Nta videwo zirahari',
  'player.noVideosHint': 'Ohereza videwo yawe ya mbere cyangwa ufungure iz’urugero.',
  'player.views': 'barebye',
  'player.aiPicks': 'AI Igutoranyiriza',
  'player.picking': 'Birimo gutoranya...',
  'player.recommendedTitle': 'Bikugenewe',
  'player.loadShowcase': 'Fungura iz’urugero',
  'player.subtitle': 'Inkuru ndende, amashusho n’amasomo by’abahanzi bo kuri DIEUDONNE.',
  'player.searchVideos': 'Shakisha videwo',
  'player.moreVideosHint': 'Izindi videwo zizagaragara uko abahanzi bazishyiraho.',
  'shorts.title': 'Shorts',
  'shorts.newShort': 'Short nshya',
  'shorts.createShort': 'Kora Short',
  'shorts.empty': 'Nta mashusho magufi arahari. Shyiraho aka mbere.',
  'shorts.originalAudio': 'Ijwi ry’umwimerere',
  'shorts.previous': 'Ibibanjirije',
  'shorts.next': 'Ibikurikira',
  'shorts.fitScreen': 'Garagaza yose',
  'shorts.fillScreen': 'Uzuza ekrani',
  'auth.subtitle': 'Konti imwe ya DIEUDONNE ihuza Videwo, Shorts, Imbuga, Live, Ibiganiro, Kwamamaza na Sitidiyo.',
  'auth.google': 'Komeza na Google',
  'auth.emailTab': 'Imeyili',
  'auth.phoneTab': 'Telefoni OTP',
  'auth.forgot': 'Wibagiwe ijambobanga?',
  'auth.sendOtp': 'Ohereza kode OTP',
  'auth.verifyOtp': 'Emeza winjire',
  'stories.title': 'Inkuru',
  'stories.add': 'Ongeraho Inkuru',
  'live.title': 'Amashusho Imbonankubone',
  'live.goLive': 'Tangira Live',
  'live.endStream': 'Hagarika Live',
  'live.noStreams': 'Nta Live ihari ubu. Tangira iyambere.',
  'creator.title': 'Sitidiyo y’Abahanzi',
  'creator.subtitle': 'Imibare nyayo, gucunga ibihangano, n’uburyo bw’amafaranga busobanutse.',
  'creator.monetization': 'Amafaranga',
  'creator.overview': 'Incamake',
  'creator.content': 'Ibihangano',
  'creator.payouts': 'Kwishyurwa',
  'creator.eligibility': 'Ibisabwa byo Kwishyurwa',
  'admin.title': 'Ibiro by’Umuyobozi Mukuru',
  'admin.subtitle': 'Ubuyobozi bwite bwa nyir’urubuga, kugenzura ibirimo, ubwishyu n’amateka.',
  'admin.privacyNote': 'Ubutumwa bwite bw’abantu n’amatsinda burinzwe kandi abayobozi ntibashobora kubusoma.',
  'privacy.title': 'Ibanga n’Umutekano',
  'privacy.deleteAccount': 'Siba Konti Yanjye',
  'profile.signInTitle': 'Umwirondoro wawe kuri DIEUDONNE',
  'profile.signInSubtitle': 'Injira rimwe ucunge videwo, shorts, inshuti, ubutumwa n’ibimenyetso ahantu hamwe.',
  'profile.editProfile': 'Hindura umwirondoro',
  'profile.myContent': 'Ibihangano byanjye',
  'profile.friends': 'Inshuti',
  'profile.subscribers': 'abiyandikishije',
  'profile.followers': 'abakurikira',
  'profile.videos': 'videwo',
  'profile.posts': 'Inyandiko',
  'profile.markAllRead': 'Soma byose',
  'profile.noNotifications': 'Nta bimenyetso birahari.',
  'profile.noFriends': 'Nta nshuti zirahari. Sura Imbuga umenye abantu kuri DIEUDONNE.',
  'profile.languageHeading': 'Ururimi n’Akarere',
  'profile.savedLanguage': 'Ururimi rubitswe kuri konti yawe.',
  'profile.settingsTab': 'Ibanga n’Igenamiterere',
  'ai.title': 'Umutoza AI wa DIEUDONNE',
  'ai.placeholder': 'Baza ibitekerezo bya videwo, ubusobanuro, cyangwa gusemura...',
  'ads.title': 'Gucunga Kwamamaza',
  'ads.subtitle': 'Kora amatangazo yamamazwa afite imibare nyayo y’abarebye n’abakanze.',
  'ads.sponsored': 'Byamamazwa',
  'support.title': 'Ubufasha',
};

const FR: Dict = {
  'nav.video': 'Vidéo',
  'nav.shorts': 'Shorts',
  'nav.social': 'Social',
  'nav.live': 'Direct',
  'nav.chat': 'Chat',
  'nav.ads': 'Pubs',
  'nav.creator': 'Studio',
  'nav.admin': 'Admin',
  'nav.profile': 'Profil',
  'nav.more': 'Plus',
  'action.signIn': 'Connexion',
  'action.signOut': 'Déconnexion',
  'action.search': 'Rechercher',
  'action.assistant': 'Assistant IA',
  'action.notifications': 'Notifications',
  'action.upload': 'Publier',
  'action.report': 'Signaler',
  'action.apply': 'Postuler',
  'action.cancel': 'Annuler',
  'action.save': 'Enregistrer',
  'action.delete': 'Supprimer',
  'action.close': 'Fermer',
  'action.back': 'Retour',
  'action.share': 'Partager',
  'action.like': 'J’aime',
  'action.follow': 'Suivre',
  'action.following': 'Abonné',
  'action.subscribe': 'S’abonner',
  'action.subscribed': 'Abonné',
  'action.dismiss': 'Ignorer',
  'action.continue': 'Continuer',
  'action.lightMode': 'Clair',
  'action.darkMode': 'Sombre',
  'action.changeLanguage': 'Changer de langue',
  'home.searchPlaceholder': 'Rechercher vidéos, shorts, posts, créateurs...',
  'home.tagline': 'Vidéo · Chat · Social · Shorts',
  'onboarding.title': 'Choisissez votre langue',
  'onboarding.subtitle': 'DIEUDONNE traduit menus, boutons, notifications et paramètres dans votre langue.',
  'onboarding.continue': 'Continuer sur DIEUDONNE',
  'onboarding.changeLater': 'Vous pouvez changer de langue à tout moment dans les paramètres.',
  'onboarding.rtlBadge': 'RTL',
  'player.play': 'Lire',
  'player.pause': 'Pause',
  'player.mute': 'Couper le son',
  'player.unmute': 'Activer le son',
  'player.volume': 'Volume',
  'player.captions': 'Sous-titres',
  'player.captionsOn': 'Sous-titres activés',
  'player.captionsOff': 'Sous-titres désactivés',
  'player.quality': 'Qualité',
  'player.autoQuality': 'Auto (Adaptatif)',
  'player.dataSaver': '360p (Éco données)',
  'player.fullscreen': 'Plein écran',
  'player.exitFullscreen': 'Quitter le plein écran',
  'player.buffering': 'Chargement de la vidéo...',
  'player.preview': 'Aperçu HD',
  'player.upNext': 'À suivre',
  'player.backToVideos': 'Retour aux vidéos',
  'player.comments': 'Commentaires',
  'player.noVideos': 'Aucune vidéo pour le moment',
  'player.noVideosHint': 'Publiez votre première vidéo ou chargez la démo pour explorer Vidéo, Shorts et Social.',
  'player.views': 'vues',
  'player.aiPicks': 'Sélection IA',
  'player.picking': 'Analyse...',
  'player.recommendedTitle': 'Recommandé pour vous',
  'player.loadShowcase': 'Charger la démo',
  'player.subtitle': 'Récits longs, documentaires et tutoriels de créateurs sur DIEUDONNE.',
  'player.searchVideos': 'Rechercher des vidéos',
  'player.moreVideosHint': 'D’autres vidéos apparaîtront au fil des publications.',
  'shorts.title': 'Shorts',
  'shorts.newShort': 'Nouveau Short',
  'shorts.createShort': 'Créer un Short',
  'shorts.empty': 'Aucun short vertical. Publiez votre premier clip ou chargez la démo.',
  'shorts.originalAudio': 'Audio original',
  'shorts.previous': 'Short précédent',
  'shorts.next': 'Short suivant',
  'shorts.fitScreen': 'Ajuster',
  'shorts.fillScreen': 'Remplir',
  'auth.subtitle': 'Un seul compte DIEUDONNE connecte Vidéo, Shorts, Social, Direct, Chat, Pubs et Studio.',
  'auth.google': 'Continuer avec Google',
  'auth.emailTab': 'E-mail',
  'auth.phoneTab': 'Téléphone OTP',
  'auth.forgot': 'Mot de passe oublié ?',
  'auth.sendOtp': 'Envoyer le code OTP',
  'auth.verifyOtp': 'Vérifier et entrer',
  'stories.title': 'Stories',
  'stories.add': 'Ajouter',
  'live.title': 'Diffusions en direct',
  'live.goLive': 'Passer en direct',
  'live.endStream': 'Terminer',
  'live.noStreams': 'Aucun direct en cours. Lancez la première diffusion.',
  'creator.title': 'Studio Créateur',
  'creator.subtitle': 'Statistiques réelles, gestion du contenu et monétisation transparente.',
  'creator.monetization': 'Monétisation',
  'creator.overview': 'Aperçu',
  'creator.content': 'Contenu',
  'creator.payouts': 'Paiements',
  'creator.eligibility': 'Critères d’éligibilité',
  'admin.title': 'Tableau Super Admin',
  'admin.subtitle': 'Gouvernance réservée au propriétaire, modération, pubs et journaux.',
  'admin.privacyNote': 'Les messages privés et de groupe sont strictement exclus de l’accès administrateur.',
  'privacy.title': 'Confidentialité et sécurité',
  'privacy.deleteAccount': 'Supprimer mon compte',
  'profile.signInTitle': 'Votre profil DIEUDONNE',
  'profile.signInSubtitle': 'Connectez-vous une fois pour gérer vidéos, shorts, amis, messages et notifications.',
  'profile.editProfile': 'Modifier le profil',
  'profile.myContent': 'Mon contenu',
  'profile.friends': 'Amis',
  'profile.subscribers': 'abonnés',
  'profile.followers': 'abonnés',
  'profile.videos': 'vidéos',
  'profile.posts': 'Publications',
  'profile.markAllRead': 'Tout marquer comme lu',
  'profile.noNotifications': 'Aucune notification pour le moment.',
  'profile.noFriends': 'Aucun ami encore connecté. Visitez Social pour découvrir la communauté.',
  'profile.languageHeading': 'Langue et région',
  'profile.savedLanguage': 'Langue enregistrée sur votre compte.',
  'profile.settingsTab': 'Confidentialité & Paramètres',
  'ai.title': 'Assistant IA DIEUDONNE',
  'ai.placeholder': 'Demandez des idées vidéo, légendes, aide monétisation ou traduction...',
  'ads.title': 'Gestion Publicitaire',
  'ads.subtitle': 'Créez des campagnes sponsorisées transparentes avec statistiques réelles.',
  'ads.sponsored': 'Sponsorisé',
  'support.title': 'Aide & Support',
};

const SW: Dict = {
  'nav.video': 'Video',
  'nav.shorts': 'Fupi',
  'nav.social': 'Jamii',
  'nav.live': 'Mubashara',
  'nav.chat': 'Gumzo',
  'nav.ads': 'Matangazo',
  'nav.creator': 'Studio',
  'nav.admin': 'Usimamizi',
  'nav.profile': 'Wasifu',
  'nav.more': 'Zaidi',
  'action.signIn': 'Ingia',
  'action.signOut': 'Toka',
  'action.search': 'Tafuta',
  'action.assistant': 'Msaidizi AI',
  'action.notifications': 'Arifa',
  'action.upload': 'Pakia',
  'action.report': 'Ripoti',
  'action.apply': 'Omba',
  'action.cancel': 'Ghairi',
  'action.save': 'Hifadhi',
  'action.delete': 'Futa',
  'action.close': 'Funga',
  'action.back': 'Rudi',
  'action.share': 'Shiriki',
  'action.like': 'Penda',
  'action.follow': 'Fuata',
  'action.following': 'Unafuata',
  'action.subscribe': 'Jisajili',
  'action.subscribed': 'Umejisajili',
  'action.dismiss': 'Ondoa',
  'action.continue': 'Endelea',
  'action.lightMode': 'Mwanga',
  'action.darkMode': 'Giza',
  'action.changeLanguage': 'Badilisha lugha',
  'home.searchPlaceholder': 'Tafuta video, fupi, machapisho, wabunifu...',
  'home.tagline': 'Video · Gumzo · Jamii · Fupi',
  'onboarding.title': 'Chagua lugha yako',
  'onboarding.subtitle': 'DIEUDONNE inatafsiri menyu, vitufe, arifa na mipangilio kwa lugha unayopenda.',
  'onboarding.continue': 'Endelea kwenye DIEUDONNE',
  'onboarding.changeLater': 'Unaweza kubadilisha lugha wakati wowote katika mipangilio.',
  'onboarding.rtlBadge': 'RTL',
  'player.play': 'Cheza',
  'player.pause': 'Sitisha',
  'player.mute': 'Zima sauti',
  'player.unmute': 'Washa sauti',
  'player.volume': 'Sauti',
  'player.captions': 'Manukuu',
  'player.captionsOn': 'Manukuu yamewashwa',
  'player.captionsOff': 'Manukuu yamezimwa',
  'player.quality': 'Ubora',
  'player.autoQuality': 'Otomatiki',
  'player.dataSaver': '360p (Okoa data)',
  'player.fullscreen': 'Skrini nzima',
  'player.exitFullscreen': 'Toka skrini nzima',
  'player.buffering': 'Inapakia video...',
  'player.preview': 'Hakikisho HD',
  'player.upNext': 'Inayofuata',
  'player.backToVideos': 'Rudi kwenye Video',
  'player.comments': 'Maoni',
  'player.noVideos': 'Hakuna video bado',
  'player.noVideosHint': 'Pakia video yako ya kwanza au pakia mfano ili kuanza.',
  'player.views': 'waliotazama',
  'player.aiPicks': 'Chaguo la AI',
  'player.picking': 'Inachagua...',
  'player.recommendedTitle': 'Zilizopendekezwa kwako',
  'player.loadShowcase': 'Pakia Mfano',
  'player.subtitle': 'Hadithi ndefu, makala na mafunzo kutoka kwa wabunifu wa DIEUDONNE.',
  'player.searchVideos': 'Tafuta video',
  'player.moreVideosHint': 'Video zaidi zitaonekana wabunifu wakipakia.',
  'shorts.title': 'Fupi',
  'shorts.newShort': 'Video Fupi Mpya',
  'shorts.createShort': 'Unda Fupi',
  'shorts.empty': 'Hakuna video fupi bado. Pakia ya kwanza.',
  'shorts.originalAudio': 'Sauti asilia',
  'shorts.previous': 'Iliyopita',
  'shorts.next': 'Inayofuata',
  'shorts.fitScreen': 'Toshea fremu',
  'shorts.fillScreen': 'Jaza skrini',
  'auth.subtitle': 'Akaunti moja ya DIEUDONNE inaunganisha Video, Fupi, Jamii, Mubashara, Gumzo, Matangazo na Studio.',
  'auth.google': 'Endelea na Google',
  'auth.emailTab': 'Barua pepe',
  'auth.phoneTab': 'Simu OTP',
  'auth.forgot': 'Umesahau nenosiri?',
  'auth.sendOtp': 'Tuma msimbo OTP',
  'auth.verifyOtp': 'Thibitisha na uingie',
  'stories.title': 'Hadithi',
  'stories.add': 'Ongeza Hadithi',
  'live.title': 'Matangazo Mubashara',
  'live.goLive': 'Anza Mubashara',
  'live.endStream': 'Maliza',
  'live.noStreams': 'Hakuna matangazo mubashara sasa hivi. Anza la kwanza.',
  'creator.title': 'Studio ya Wabunifu',
  'creator.subtitle': 'Takwimu halisi, usimamizi wa maudhui na malipo ya uwazi.',
  'creator.monetization': 'Mapato',
  'creator.overview': 'Muhtasari',
  'creator.content': 'Maudhui',
  'creator.payouts': 'Malipo',
  'creator.eligibility': 'Vigezo vya Kustahiki',
  'admin.title': 'Dashibodi ya Msimamizi Mkuu',
  'admin.subtitle': 'Udhibiti wa mmiliki, ukaguzi wa maudhui, matangazo na kumbukumbu.',
  'admin.privacyNote': 'Ujumbe wa faragha na wa vikundi hauwezi kusomwa na wasimamizi.',
  'privacy.title': 'Faragha na Usalama',
  'privacy.deleteAccount': 'Futa Akaunti Yangu',
  'profile.signInTitle': 'Wasifu wako wa DIEUDONNE',
  'profile.signInSubtitle': 'Ingia mara moja usimamie video, fupi, marafiki, ujumbe na arifa.',
  'profile.editProfile': 'Hariri wasifu',
  'profile.myContent': 'Maudhui yangu',
  'profile.friends': 'Marafiki',
  'profile.subscribers': 'waliojisajili',
  'profile.followers': 'wafuasi',
  'profile.videos': 'video',
  'profile.posts': 'Machapisho',
  'profile.markAllRead': 'Soma zote',
  'profile.noNotifications': 'Hakuna arifa bado.',
  'profile.noFriends': 'Hakuna marafiki bado. Tembelea Jamii kugundua watu.',
  'profile.languageHeading': 'Lugha na Eneo',
  'profile.savedLanguage': 'Lugha imehifadhiwa kwenye akaunti yako.',
  'profile.settingsTab': 'Faragha na Mipangilio',
  'ai.title': 'Msaidizi AI wa DIEUDONNE',
  'ai.placeholder': 'Uliza mawazo ya video, manukuu, mapato au tafsiri...',
  'ads.title': 'Meneja wa Matangazo',
  'ads.subtitle': 'Unda matangazo ya uwazi yenye takwimu halisi za watazamaji.',
  'ads.sponsored': 'Imedhaminiwa',
  'support.title': 'Msaada',
};

const AR: Dict = {
  'nav.video': 'فيديو',
  'nav.shorts': 'مقاطع قصيرة',
  'nav.social': 'اجتماعي',
  'nav.live': 'مباشر',
  'nav.chat': 'محادثات',
  'nav.ads': 'إعلانات',
  'nav.creator': 'الاستوديو',
  'nav.admin': 'الإدارة',
  'nav.profile': 'الملف الشخصي',
  'nav.more': 'المزيد',
  'action.signIn': 'تسجيل الدخول',
  'action.signOut': 'تسجيل الخروج',
  'action.search': 'بحث',
  'action.assistant': 'مساعد الذكاء الاصطناعي',
  'action.notifications': 'الإشعارات',
  'action.upload': 'رفع',
  'action.report': 'إبلاغ',
  'action.apply': 'تقديم',
  'action.cancel': 'إلغاء',
  'action.save': 'حفظ',
  'action.delete': 'حذف',
  'action.close': 'إغلاق',
  'action.back': 'رجوع',
  'action.share': 'مشاركة',
  'action.like': 'إعجاب',
  'action.follow': 'متابعة',
  'action.following': 'تتابعه',
  'action.subscribe': 'اشتراك',
  'action.subscribed': 'مشترك',
  'action.dismiss': 'تجاهل',
  'action.continue': 'متابعة',
  'action.lightMode': 'فاتح',
  'action.darkMode': 'داكن',
  'action.changeLanguage': 'تغيير اللغة',
  'home.searchPlaceholder': 'ابحث في الفيديو، المقاطع القصيرة، المنشورات، المبدعين...',
  'home.tagline': 'فيديو · محادثات · اجتماعي · مقاطع قصيرة',
  'onboarding.title': 'اختر لغتك',
  'onboarding.subtitle': 'يقوم DIEUDONNE بترجمة القوائم والأزرار والإشعارات والإعدادات إلى لغتك المفضلة.',
  'onboarding.continue': 'المتابعة إلى DIEUDONNE',
  'onboarding.changeLater': 'يمكنك تغيير اللغة في أي وقت من الإعدادات.',
  'onboarding.rtlBadge': 'من اليمين لليسار',
  'player.play': 'تشغيل',
  'player.pause': 'إيقاف مؤقت',
  'player.mute': 'كتم الصوت',
  'player.unmute': 'تشغيل الصوت',
  'player.volume': 'مستوى الصوت',
  'player.captions': 'الترجمة',
  'player.captionsOn': 'الترجمة مفعلة',
  'player.captionsOff': 'الترجمة متوقفة',
  'player.quality': 'الجودة',
  'player.autoQuality': 'تلقائي (تكيفي)',
  'player.dataSaver': '360p (توفير البيانات)',
  'player.fullscreen': 'ملء الشاشة',
  'player.exitFullscreen': 'إنهاء ملء الشاشة',
  'player.buffering': 'جاري تحميل الفيديو...',
  'player.preview': 'معاينة HD',
  'player.upNext': 'التالي',
  'player.backToVideos': 'العودة إلى الفيديو',
  'player.comments': 'التعليقات',
  'player.noVideos': 'لا توجد فيديوهات بعد',
  'player.noVideosHint': 'ارفع أول فيديو لك أو حمّل العرض التجريبي لبدء الاستكشاف.',
  'player.views': 'مشاهدة',
  'player.aiPicks': 'اختيارات AI',
  'player.picking': 'جاري الاختيار...',
  'player.recommendedTitle': 'موصى به لك',
  'player.loadShowcase': 'تحميل العرض التجريبي',
  'player.subtitle': 'قصص طويلة ووثائقيات ودروس من مبدعي DIEUDONNE.',
  'player.searchVideos': 'ابحث في الفيديوهات',
  'player.moreVideosHint': 'ستظهر فيديوهات أخرى عندما يرفعها المبدعون.',
  'shorts.title': 'مقاطع قصيرة',
  'shorts.newShort': 'مقطع جديد',
  'shorts.createShort': 'إنشاء مقطع',
  'shorts.empty': 'لا توجد مقاطع قصيرة بعد. انشر أول مقطع لك.',
  'shorts.originalAudio': 'صوت أصلي',
  'shorts.previous': 'المقطع السابق',
  'shorts.next': 'المقطع التالي',
  'shorts.fitScreen': 'ملاءمة الإطار',
  'shorts.fillScreen': 'ملء الإطار',
  'auth.subtitle': 'حساب واحد في DIEUDONNE يربط الفيديو والمقاطع القصيرة والاجتماعي والمباشر والمحادثات والإعلانات والاستوديو.',
  'auth.google': 'المتابعة باستخدام Google',
  'auth.emailTab': 'البريد الإلكتروني',
  'auth.phoneTab': 'الهاتف OTP',
  'auth.forgot': 'هل نسيت كلمة المرور؟',
  'auth.sendOtp': 'إرسال رمز التحقق',
  'auth.verifyOtp': 'تحقق وسجل الدخول',
  'stories.title': 'القصص',
  'stories.add': 'إضافة قصة',
  'live.title': 'البث المباشر',
  'live.goLive': 'بدء البث',
  'live.endStream': 'إنهاء البث',
  'live.noStreams': 'لا يوجد بث مباشر الآن. ابدأ أول بث.',
  'creator.title': 'استوديو المبدعين',
  'creator.subtitle': 'إحصائيات حقيقية وإدارة المحتوى وتحقيق أرباح بشفافية.',
  'creator.monetization': 'تحقيق الأرباح',
  'creator.overview': 'نظرة عامة',
  'creator.content': 'المحتوى',
  'creator.payouts': 'المدفوعات',
  'creator.eligibility': 'شروط الأهلية',
  'admin.title': 'لوحة المشرف العام',
  'admin.subtitle': 'إدارة المالك والمراقبة والموافقات والإعلانات وسجلات التدقيق.',
  'admin.privacyNote': 'الرسائل الخاصة ورسائل المجموعات مستبعدة تماماً من وصول المشرفين.',
  'privacy.title': 'الخصوصية والأمان',
  'privacy.deleteAccount': 'حذف حسابي',
  'profile.signInTitle': 'ملفك الشخصي على DIEUDONNE',
  'profile.signInSubtitle': 'سجل الدخول مرة واحدة لإدارة الفيديوهات والمقاطع والأصدقاء والرسائل والإشعارات.',
  'profile.editProfile': 'تعديل الملف',
  'profile.myContent': 'محتواي',
  'profile.friends': 'الأصدقاء',
  'profile.subscribers': 'مشترك',
  'profile.followers': 'متابع',
  'profile.videos': 'فيديو',
  'profile.posts': 'المنشورات',
  'profile.markAllRead': 'تحديد الكل كمقروء',
  'profile.noNotifications': 'لا توجد إشعارات بعد.',
  'profile.noFriends': 'لا يوجد أصدقاء بعد. زر القسم الاجتماعي للتعرف على الناس.',
  'profile.languageHeading': 'اللغة والمنطقة',
  'profile.savedLanguage': 'تم حفظ اللغة في حسابك.',
  'profile.settingsTab': 'الخصوصية والإعدادات',
  'ai.title': 'مساعد DIEUDONNE الذكي',
  'ai.placeholder': 'اسأل عن أفكار الفيديو أو الترجمة أو تحقيق الأرباح...',
  'ads.title': 'إدارة الإعلانات',
  'ads.subtitle': 'أنشئ حملات إعلانية شفافة بتحليلات حقيقية للمشاهدات والنقرات.',
  'ads.sponsored': 'ممول',
  'support.title': 'الدعم الفني',
};

const ES: Dict = {
  'nav.video': 'Video',
  'nav.shorts': 'Shorts',
  'nav.social': 'Social',
  'nav.live': 'En vivo',
  'nav.chat': 'Chat',
  'nav.ads': 'Anuncios',
  'nav.creator': 'Estudio',
  'nav.admin': 'Admin',
  'nav.profile': 'Perfil',
  'nav.more': 'Más',
  'action.signIn': 'Iniciar sesión',
  'action.signOut': 'Cerrar sesión',
  'action.search': 'Buscar',
  'action.assistant': 'Asistente IA',
  'action.notifications': 'Notificaciones',
  'action.upload': 'Subir',
  'action.report': 'Reportar',
  'action.apply': 'Solicitar',
  'action.cancel': 'Cancelar',
  'action.save': 'Guardar',
  'action.delete': 'Eliminar',
  'action.close': 'Cerrar',
  'action.back': 'Atrás',
  'action.share': 'Compartir',
  'action.like': 'Me gusta',
  'action.follow': 'Seguir',
  'action.following': 'Siguiendo',
  'action.subscribe': 'Suscribirse',
  'action.subscribed': 'Suscrito',
  'action.dismiss': 'Descartar',
  'action.continue': 'Continuar',
  'action.lightMode': 'Claro',
  'action.darkMode': 'Oscuro',
  'action.changeLanguage': 'Cambiar idioma',
  'home.searchPlaceholder': 'Buscar videos, shorts, publicaciones, creadores...',
  'home.tagline': 'Video · Chat · Social · Shorts',
  'onboarding.title': 'Elige tu idioma',
  'onboarding.subtitle': 'DIEUDONNE traduce menús, botones, notificaciones y ajustes a tu idioma.',
  'onboarding.continue': 'Continuar a DIEUDONNE',
  'onboarding.changeLater': 'Puedes cambiar tu idioma en cualquier momento en Configuración.',
  'onboarding.rtlBadge': 'RTL',
  'player.play': 'Reproducir',
  'player.pause': 'Pausar',
  'player.mute': 'Silenciar',
  'player.unmute': 'Activar sonido',
  'player.volume': 'Volumen',
  'player.captions': 'Subtítulos',
  'player.captionsOn': 'Subtítulos activados',
  'player.captionsOff': 'Subtítulos desactivados',
  'player.quality': 'Calidad',
  'player.autoQuality': 'Auto (Adaptable)',
  'player.dataSaver': '360p (Ahorro de datos)',
  'player.fullscreen': 'Pantalla completa',
  'player.exitFullscreen': 'Salir de pantalla completa',
  'player.buffering': 'Cargando video...',
  'player.preview': 'Vista previa HD',
  'player.upNext': 'A continuación',
  'player.backToVideos': 'Volver a Videos',
  'player.comments': 'Comentarios',
  'player.noVideos': 'Aún no hay videos',
  'player.noVideosHint': 'Sube tu primer video o carga la muestra inicial.',
  'player.views': 'vistas',
  'player.aiPicks': 'Selección IA',
  'player.picking': 'Eligiendo...',
  'player.recommendedTitle': 'Recomendado para ti',
  'player.loadShowcase': 'Cargar muestra inicial',
  'player.subtitle': 'Historias largas, documentales y tutoriales de creadores en DIEUDONNE.',
  'player.searchVideos': 'Buscar videos',
  'player.moreVideosHint': 'Más videos aparecerán a medida que los creadores suban contenido.',
  'shorts.title': 'Shorts',
  'shorts.newShort': 'Nuevo Short',
  'shorts.createShort': 'Crear Short',
  'shorts.empty': 'Aún no hay shorts verticales. Publica tu primer clip.',
  'shorts.originalAudio': 'Audio original',
  'shorts.previous': 'Short anterior',
  'shorts.next': 'Siguiente short',
  'shorts.fitScreen': 'Ajustar',
  'shorts.fillScreen': 'Llenar',
  'auth.subtitle': 'Una sola cuenta DIEUDONNE conecta Video, Shorts, Social, En vivo, Chat, Anuncios y Estudio.',
  'auth.google': 'Continuar con Google',
  'auth.emailTab': 'Correo',
  'auth.phoneTab': 'Teléfono OTP',
  'auth.forgot': '¿Olvidaste tu contraseña?',
  'auth.sendOtp': 'Enviar código OTP',
  'auth.verifyOtp': 'Verificar e ingresar',
  'stories.title': 'Historias',
  'stories.add': 'Añadir',
  'live.title': 'Transmisiones en vivo',
  'live.goLive': 'Emitir en vivo',
  'live.endStream': 'Finalizar',
  'live.noStreams': 'No hay transmisiones ahora. Inicia la primera.',
  'creator.title': 'Estudio de Creadores',
  'creator.subtitle': 'Analíticas reales, gestión de contenido y monetización transparente.',
  'creator.monetization': 'Monetización',
  'creator.overview': 'Resumen',
  'creator.content': 'Contenido',
  'creator.payouts': 'Pagos',
  'creator.eligibility': 'Requisitos',
  'admin.title': 'Panel Super Admin',
  'admin.subtitle': 'Control del propietario, moderación, anuncios y registros.',
  'admin.privacyNote': 'Los mensajes privados y de grupo están estrictamente excluidos del acceso administrativo.',
  'privacy.title': 'Privacidad y Seguridad',
  'privacy.deleteAccount': 'Eliminar mi cuenta',
  'profile.signInTitle': 'Tu perfil de DIEUDONNE',
  'profile.signInSubtitle': 'Inicia sesión una vez para gestionar videos, shorts, amigos, mensajes y notificaciones.',
  'profile.editProfile': 'Editar perfil',
  'profile.myContent': 'Mi contenido',
  'profile.friends': 'Amigos',
  'profile.subscribers': 'suscriptores',
  'profile.followers': 'seguidores',
  'profile.videos': 'videos',
  'profile.posts': 'Publicaciones',
  'profile.markAllRead': 'Marcar todo leído',
  'profile.noNotifications': 'Aún no hay notificaciones.',
  'profile.noFriends': 'Aún no tienes amigos conectados. Visita Social.',
  'profile.languageHeading': 'Idioma y región',
  'profile.savedLanguage': 'Idioma guardado en tu cuenta.',
  'profile.settingsTab': 'Privacidad y ajustes',
  'ai.title': 'Asistente IA DIEUDONNE',
  'ai.placeholder': 'Pide ideas de video, subtítulos, monetización o traducciones...',
  'ads.title': 'Gestor de Anuncios',
  'ads.subtitle': 'Crea anuncios patrocinados transparentes con analíticas reales.',
  'ads.sponsored': 'Patrocinado',
  'support.title': 'Soporte',
};

const PT: Dict = {
  'nav.video': 'Vídeo',
  'nav.shorts': 'Shorts',
  'nav.social': 'Social',
  'nav.live': 'Ao vivo',
  'nav.chat': 'Chat',
  'nav.ads': 'Anúncios',
  'nav.creator': 'Estúdio',
  'nav.admin': 'Admin',
  'nav.profile': 'Perfil',
  'nav.more': 'Mais',
  'action.signIn': 'Entrar',
  'action.signOut': 'Sair',
  'action.search': 'Pesquisar',
  'action.assistant': 'Assistente IA',
  'action.notifications': 'Notificações',
  'action.upload': 'Enviar',
  'action.report': 'Denunciar',
  'action.apply': 'Solicitar',
  'action.cancel': 'Cancelar',
  'action.save': 'Salvar',
  'action.delete': 'Excluir',
  'action.close': 'Fechar',
  'action.back': 'Voltar',
  'action.share': 'Compartilhar',
  'action.like': 'Curtir',
  'action.follow': 'Seguir',
  'action.following': 'Seguindo',
  'action.subscribe': 'Inscrever-se',
  'action.subscribed': 'Inscrito',
  'action.dismiss': 'Dispensar',
  'action.continue': 'Continuar',
  'action.lightMode': 'Claro',
  'action.darkMode': 'Escuro',
  'action.changeLanguage': 'Alterar idioma',
  'home.searchPlaceholder': 'Pesquisar vídeos, shorts, posts, criadores...',
  'home.tagline': 'Vídeo · Chat · Social · Shorts',
  'onboarding.title': 'Escolha seu idioma',
  'onboarding.subtitle': 'O DIEUDONNE traduz menus, botões, notificações e configurações para seu idioma.',
  'onboarding.continue': 'Continuar para DIEUDONNE',
  'onboarding.changeLater': 'Você pode alterar seu idioma quando quiser nas configurações.',
  'onboarding.rtlBadge': 'RTL',
  'player.play': 'Reproduzir',
  'player.pause': 'Pausar',
  'player.mute': 'Silenciar',
  'player.unmute': 'Ativar som',
  'player.volume': 'Volume',
  'player.captions': 'Legendas',
  'player.captionsOn': 'Legendas ativadas',
  'player.captionsOff': 'Legendas desativadas',
  'player.quality': 'Qualidade',
  'player.autoQuality': 'Auto (Adaptativo)',
  'player.dataSaver': '360p (Economia)',
  'player.fullscreen': 'Tela cheia',
  'player.exitFullscreen': 'Sair da tela cheia',
  'player.buffering': 'Carregando vídeo...',
  'player.preview': 'Prévia HD',
  'player.upNext': 'A seguir',
  'player.backToVideos': 'Voltar para Vídeos',
  'player.comments': 'Comentários',
  'player.noVideos': 'Nenhum vídeo ainda',
  'player.noVideosHint': 'Envie seu primeiro vídeo ou carregue a vitrine inicial.',
  'player.views': 'visualizações',
  'player.aiPicks': 'Escolhas IA',
  'player.picking': 'Escolhendo...',
  'player.recommendedTitle': 'Recomendado para você',
  'player.loadShowcase': 'Carregar vitrine inicial',
  'player.subtitle': 'Histórias longas, documentários e tutoriais de criadores no DIEUDONNE.',
  'player.searchVideos': 'Pesquisar vídeos',
  'player.moreVideosHint': 'Mais vídeos aparecerão conforme os criadores enviarem.',
  'shorts.title': 'Shorts',
  'shorts.newShort': 'Novo Short',
  'shorts.createShort': 'Criar Short',
  'shorts.empty': 'Nenhum short vertical ainda. Publique seu primeiro clipe.',
  'shorts.originalAudio': 'Áudio original',
  'shorts.previous': 'Short anterior',
  'shorts.next': 'Próximo short',
  'shorts.fitScreen': 'Ajustar',
  'shorts.fillScreen': 'Preencher',
  'auth.subtitle': 'Uma conta DIEUDONNE conecta Vídeo, Shorts, Social, Ao vivo, Chat, Anúncios e Estúdio.',
  'auth.google': 'Continuar com Google',
  'auth.emailTab': 'E-mail',
  'auth.phoneTab': 'Telefone OTP',
  'auth.forgot': 'Esqueceu a senha?',
  'auth.sendOtp': 'Enviar código OTP',
  'auth.verifyOtp': 'Verificar e entrar',
  'stories.title': 'Stories',
  'stories.add': 'Adicionar',
  'live.title': 'Transmissões ao vivo',
  'live.goLive': 'Transmitir',
  'live.endStream': 'Encerrar',
  'live.noStreams': 'Nenhuma live agora. Comece a primeira.',
  'creator.title': 'Estúdio de Criadores',
  'creator.subtitle': 'Métricas reais, gestão de conteúdo e monetização transparente.',
  'creator.monetization': 'Monetização',
  'creator.overview': 'Visão geral',
  'creator.content': 'Conteúdo',
  'creator.payouts': 'Pagamentos',
  'creator.eligibility': 'Elegibilidade',
  'admin.title': 'Painel Super Admin',
  'admin.subtitle': 'Governança do proprietário, moderação, anúncios e logs.',
  'admin.privacyNote': 'Mensagens privadas e de grupo são estritamente excluídas do acesso administrativo.',
  'privacy.title': 'Privacidade e Segurança',
  'privacy.deleteAccount': 'Excluir minha conta',
  'profile.signInTitle': 'Seu perfil DIEUDONNE',
  'profile.signInSubtitle': 'Entre uma vez para gerenciar vídeos, shorts, amigos, mensagens e notificações.',
  'profile.editProfile': 'Editar perfil',
  'profile.myContent': 'Meu conteúdo',
  'profile.friends': 'Amigos',
  'profile.subscribers': 'inscritos',
  'profile.followers': 'seguidores',
  'profile.videos': 'vídeos',
  'profile.posts': 'Publicações',
  'profile.markAllRead': 'Marcar tudo como lido',
  'profile.noNotifications': 'Nenhuma notificação ainda.',
  'profile.noFriends': 'Nenhum amigo ainda. Visite o Social para conhecer pessoas.',
  'profile.languageHeading': 'Idioma e região',
  'profile.savedLanguage': 'Idioma salvo na sua conta.',
  'profile.settingsTab': 'Privacidade e ajustes',
  'ai.title': 'Assistente IA DIEUDONNE',
  'ai.placeholder': 'Peça ideias de vídeo, legendas, monetização ou traduções...',
  'ads.title': 'Gerenciador de Anúncios',
  'ads.subtitle': 'Crie anúncios patrocinados transparentes com métricas reais.',
  'ads.sponsored': 'Patrocinado',
  'support.title': 'Suporte',
};

const ZH: Dict = {
  'nav.video': '视频',
  'nav.shorts': '短视频',
  'nav.social': '社交',
  'nav.live': '直播',
  'nav.chat': '聊天',
  'nav.ads': '广告',
  'nav.creator': '创作中心',
  'nav.admin': '管理',
  'nav.profile': '我的',
  'nav.more': '更多',
  'action.signIn': '登录',
  'action.signOut': '退出',
  'action.search': '搜索',
  'action.assistant': 'AI 助手',
  'action.notifications': '通知',
  'action.upload': '上传',
  'action.report': '举报',
  'action.apply': '申请',
  'action.cancel': '取消',
  'action.save': '保存',
  'action.delete': '删除',
  'action.close': '关闭',
  'action.back': '返回',
  'action.share': '分享',
  'action.like': '点赞',
  'action.follow': '关注',
  'action.following': '已关注',
  'action.subscribe': '订阅',
  'action.subscribed': '已订阅',
  'action.dismiss': '关闭提示',
  'action.continue': '继续',
  'action.lightMode': '浅色',
  'action.darkMode': '深色',
  'action.changeLanguage': '切换语言',
  'home.searchPlaceholder': '搜索视频、短视频、动态和创作者...',
  'home.tagline': '视频 · 聊天 · 社交 · 短视频',
  'onboarding.title': '选择您的语言',
  'onboarding.subtitle': 'DIEUDONNE 会将菜单、按钮、通知和设置完整切换为您选择的语言。',
  'onboarding.continue': '进入 DIEUDONNE',
  'onboarding.changeLater': '您可以随时在设置中更改语言。',
  'onboarding.rtlBadge': '从右到左',
  'player.play': '播放',
  'player.pause': '暂停',
  'player.mute': '静音',
  'player.unmute': '取消静音',
  'player.volume': '音量',
  'player.captions': '字幕',
  'player.captionsOn': '字幕已开启',
  'player.captionsOff': '字幕已关闭',
  'player.quality': '画质',
  'player.autoQuality': '自动（自适应）',
  'player.dataSaver': '360p（省流）',
  'player.fullscreen': '全屏',
  'player.exitFullscreen': '退出全屏',
  'player.buffering': '视频加载中...',
  'player.preview': '高清预览',
  'player.upNext': '接下来播放',
  'player.backToVideos': '返回视频',
  'player.comments': '评论',
  'player.noVideos': '暂无视频',
  'player.noVideosHint': '上传您的第一个视频，或加载示例内容快速体验。',
  'player.views': '次观看',
  'player.aiPicks': 'AI 推荐',
  'player.picking': '推荐中...',
  'player.recommendedTitle': '为您推荐',
  'player.loadShowcase': '加载示例内容',
  'player.subtitle': '来自 DIEUDONNE 创作者的长视频、纪录片和教程。',
  'player.searchVideos': '搜索视频',
  'player.moreVideosHint': '创作者上传更多视频后将在此显示。',
  'shorts.title': '短视频',
  'shorts.newShort': '发布短视频',
  'shorts.createShort': '创建短视频',
  'shorts.empty': '暂无竖屏短视频，发布您的第一条作品吧。',
  'shorts.originalAudio': '原声',
  'shorts.previous': '上一条',
  'shorts.next': '下一条',
  'shorts.fitScreen': '适应画面',
  'shorts.fillScreen': '填充屏幕',
  'auth.subtitle': '一个 DIEUDONNE 账号打通视频、短视频、社交、直播、聊天、广告与创作中心。',
  'auth.google': '使用 Google 继续',
  'auth.emailTab': '邮箱',
  'auth.phoneTab': '手机验证码',
  'auth.forgot': '忘记密码？',
  'auth.sendOtp': '发送验证码',
  'auth.verifyOtp': '验证并登录',
  'stories.title': '快拍',
  'stories.add': '添加快拍',
  'live.title': '直播间',
  'live.goLive': '开始直播',
  'live.endStream': '结束直播',
  'live.noStreams': '当前没有直播，开启第一场直播吧。',
  'creator.title': '创作者工作室',
  'creator.subtitle': '真实数据分析、内容管理与透明的变现规则。',
  'creator.monetization': '变现',
  'creator.overview': '概览',
  'creator.content': '内容',
  'creator.payouts': '提现',
  'creator.eligibility': '申请条件',
  'admin.title': '超级管理后台',
  'admin.subtitle': '所有者专属治理、内容审核、广告管理与操作日志。',
  'admin.privacyNote': '安全规则严格禁止管理员读取私聊和群聊消息。',
  'privacy.title': '隐私与安全',
  'privacy.deleteAccount': '删除我的账号',
  'profile.signInTitle': '您的 DIEUDONNE 个人主页',
  'profile.signInSubtitle': '登录一次即可统一管理视频、短视频、好友、消息与通知。',
  'profile.editProfile': '编辑资料',
  'profile.myContent': '我的内容',
  'profile.friends': '好友',
  'profile.subscribers': '订阅者',
  'profile.followers': '粉丝',
  'profile.videos': '视频',
  'profile.posts': '动态',
  'profile.markAllRead': '全部已读',
  'profile.noNotifications': '暂无通知。',
  'profile.noFriends': '暂无好友，去社交板块认识更多朋友。',
  'profile.languageHeading': '语言与地区',
  'profile.savedLanguage': '语言已保存到您的账号。',
  'profile.settingsTab': '隐私与设置',
  'ai.title': 'DIEUDONNE AI 助手',
  'ai.placeholder': '询问视频创意、字幕文案、变现政策或翻译...',
  'ads.title': '广告管理',
  'ads.subtitle': '创建透明的赞助动态与视频广告，实时查看展示与点击数据。',
  'ads.sponsored': '赞助内容',
  'support.title': '帮助与支持',
};

const TRANSLATIONS: Record<AppLanguage, Dict> = {
  en: EN,
  rw: RW,
  fr: FR,
  sw: SW,
  ar: AR,
  es: ES,
  pt: PT,
  zh: ZH,
};

export const LANGUAGE_LABELS: Record<AppLanguage, string> = LANGUAGE_REGISTRY.reduce(
  (acc, item) => {
    acc[item.code] = item.nativeName;
    return acc;
  },
  {} as Record<AppLanguage, string>,
);

const VALID_CODES = new Set<string>(LANGUAGE_REGISTRY.map((l) => l.code));
const LANG_STORAGE_KEY = 'dieudonne-lang';
const LANG_SELECTED_KEY = 'dieudonne-lang-selected';

interface LanguageContextValue {
  language: AppLanguage;
  isRtl: boolean;
  hasSelectedLanguage: boolean;
  setLanguage: (lang: AppLanguage, onPersist?: (lang: AppLanguage) => void) => void;
  confirmLanguageSelection: (lang: AppLanguage) => void;
  syncAccountLanguage: (lang: AppLanguage | undefined | null) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved && VALID_CODES.has(saved)) return saved as AppLanguage;
    } catch {
      // ignore storage errors
    }
    return 'en';
  });

  const [hasSelectedLanguage, setHasSelectedLanguage] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(LANG_SELECTED_KEY) === 'true';
    } catch {
      return true;
    }
  });

  const meta = LANGUAGE_REGISTRY.find((l) => l.code === language) || LANGUAGE_REGISTRY[0];
  const isRtl = meta.dir === 'rtl';

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // ignore storage errors
    }
  }, [language, isRtl]);

  const setLanguage = useCallback((lang: AppLanguage, onPersist?: (l: AppLanguage) => void) => {
    if (!VALID_CODES.has(lang)) return;
    setLanguageState(lang);
    try {
      window.localStorage.setItem(LANG_SELECTED_KEY, 'true');
    } catch {
      // ignore
    }
    setHasSelectedLanguage(true);
    onPersist?.(lang);
  }, []);

  const confirmLanguageSelection = useCallback((lang: AppLanguage) => {
    if (VALID_CODES.has(lang)) {
      setLanguageState(lang);
    }
    try {
      window.localStorage.setItem(LANG_SELECTED_KEY, 'true');
    } catch {
      // ignore
    }
    setHasSelectedLanguage(true);
  }, []);

  const syncAccountLanguage = useCallback((lang: AppLanguage | undefined | null) => {
    if (!lang || !VALID_CODES.has(lang)) return;
    setLanguageState(lang);
    try {
      window.localStorage.setItem(LANG_SELECTED_KEY, 'true');
    } catch {
      // ignore
    }
    setHasSelectedLanguage(true);
  }, []);

  const t = useCallback(
    (key: TranslationKey) => TRANSLATIONS[language]?.[key] || EN[key],
    [language],
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        isRtl,
        hasSelectedLanguage,
        setLanguage,
        confirmLanguageSelection,
        syncAccountLanguage,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
