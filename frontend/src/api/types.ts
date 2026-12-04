/** Short names for the generated API types. No API type is written by hand. */
import type { components } from './schema';

type S = components['schemas'];

export type Ref = S['Ref'];
export type RecordRef = S['RecordRef'];
export type Option = S['Option'];
export type FieldError = S['FieldError'];

export type AppConfig = S['AppConfig'];
export type Me = S['Me'];
export type SearchResults = S['SearchResults'];
export type OrganizationHit = S['OrganizationHit'];
export type ContactHit = S['ContactHit'];
export type DealHit = S['DealHit'];

export type Organization = S['Organization'];
export type OrganizationRow = S['OrganizationRow'];
export type OrganizationPage = S['OrganizationPage'];
export type OrganizationDetail = S['OrganizationDetail'];
export type OrganizationCreate = S['OrganizationCreate'];
export type OrganizationUpdate = S['OrganizationUpdate'];
export type OrganizationImpact = S['OrganizationImpact'];

export type Contact = S['Contact'];
export type ContactPage = S['ContactPage'];
export type ContactDetail = S['ContactDetail'];
export type ContactSummary = S['ContactSummary'];
export type ContactCreate = S['ContactCreate'];
export type ContactUpdate = S['ContactUpdate'];
export type ContactImpact = S['ContactImpact'];
export type StatusCounts = S['StatusCounts'];

export type Deal = S['Deal'];
export type DealDetail = S['DealDetail'];
export type DealPage = S['DealPage'];
export type DealSummary = S['DealSummary'];
export type DealCreate = S['DealCreate'];
export type DealUpdate = S['DealUpdate'];
export type DealImpact = S['DealImpact'];
export type MoveRequest = S['MoveRequest'];
export type MoveResult = S['MoveResult'];
export type StageChanges = S['StageChanges'];

export type Activity = S['Activity'];
export type ActivityCreate = S['ActivityCreate'];
export type ActivityUpdate = S['ActivityUpdate'];
export type TimelinePage = S['TimelinePage'];

export type Pipeline = S['Pipeline'];
export type PipelineColumn = S['PipelineColumn'];
export type PipelineCard = S['PipelineCard'];
export type BoardFigures = S['BoardFigures'];

export type Dashboard = S['Dashboard'];
export type MonthFigures = S['MonthFigures'];
export type FunnelStage = S['FunnelStage'];
export type FollowUp = S['FollowUp'];
export type RecentActivity = S['RecentActivity'];

export type Stage = Deal['stage'];
export type Status = Contact['status'];
export type ActivityType = Activity['type'];
export type ActivityKind = Activity['kind'];

export type DeleteImpact = OrganizationImpact | ContactImpact | DealImpact;
