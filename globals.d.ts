import type * as NSD from './filewatch/NetscriptDefinitions';
import {DarknetResponseCode} from "./filewatch/NetscriptDefinitions";

declare global {
    type NS = NSD.NS
    type Player = NSD.Player
    type ProcessInfo = NSD.ProcessInfo
    type RunningScript = NSD.RunningScript
    type RecentScript = NSD.RecentScript
    type ScriptArg = NSD.ScriptArg
    type RunOptions = NSD.RunOptions;
    type FileMetadata = NSD.FileMetadata
    type SpawnOptions = NSD.SpawnOptions
    type Server = NSD.Server

    type React = NSD.React;

    type CityName= NSD.CityName
    type InfiltrationLocation = NSD.InfiltrationLocation

    type GoOpponent = NSD.GoOpponent

    type CodingContractNameEnumType = NSD.CodingContractNameEnumType
    type CodingContractName = NSD.CodingContractName
    type CodingContractObject = NSD.CodingContractObject

    type Multipliers = NSD.Multipliers;
    type BitNodeMultipliers = NSD.BitNodeMultipliers & {DarknetLabyrinthRewardsTheRedPill: number, DarknetMoneyMultiplier: number}
    type ResetInfo = NSD.ResetInfo;


    type DarknetResult = NSD.DarknetResult
    type DarknetServerDetails = NSD.DarknetServerDetails
    type DarknetResponseCode = NSD.DarknetResponseCode
    type DarknetResponseCodeType = NSD.DarknetResponseCodeType
    type CacheResult = NSD.CacheResult

    type JobName = NSD.JobName
    type FactionName = NSD.FactionName


    type BladeburnerSkillName = NSD.BladeburnerSkillName;
    type BladeburnerActionName = NSD.BladeburnerActionName
    type BladeburnerBlackOpName = NSD.BladeburnerBlackOpName;
    type BladeburnerContractName = NSD.BladeburnerContractName;
    type BladeburnerActionType = NSD.BladeburnerActionType;
    type BladeburnerOperationName = NSD.BladeburnerOperationName;



    type AutocompleteData = NSD.AutocompleteData

    type MethodsOf<T> = {
        [K in keyof T]: T[K] extends Function ? K : never;
    }[keyof T];

    type MethodParams<T, M extends MethodsOf<T>> =
        T[M] extends (...args: infer P) => any ? P : never;

    type MethodReturn<T, M extends MethodsOf<T>> =
        T[M] extends (...args: any[]) => infer R ? R : never;

    interface Array<T> {
        mapAsync<U>(
            callback: (value: T, index: number, array: T[]) => Promise<U> | U
        ): Promise<U[]>;
    }
}