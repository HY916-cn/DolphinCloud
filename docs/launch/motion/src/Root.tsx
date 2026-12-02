import {ComponentType} from 'react';
import {Composition} from 'remotion';
import {CreditScore, CREDIT_SECONDS} from './scenes/CreditScore';
import {Deposit, DEPOSIT_SECONDS} from './scenes/Deposit';
import {Interest, INTEREST_SECONDS} from './scenes/Interest';
import {Loan, LOAN_SECONDS} from './scenes/Loan';
import {LoanRepay, LOAN_REPAY_SECONDS} from './scenes/LoanRepay';
import {RateSeesaw, RATE_SECONDS} from './scenes/RateSeesaw';
import {TermDeposit, TERM_DEPOSIT_SECONDS} from './scenes/TermDeposit';
import {TermMaturity, TERM_MATURITY_SECONDS} from './scenes/TermMaturity';
import {Withdraw, WITHDRAW_SECONDS} from './scenes/Withdraw';

export const FPS = 25;

// 每段一个合成，按脚本出场顺序。样片 1920×1080；同名 …4K 为 3840×2160，画面相同，按高度等比放大。
const SCENES: {id: string; component: ComponentType; seconds: number}[] = [
  {id: 'Deposit', component: Deposit, seconds: DEPOSIT_SECONDS},
  {id: 'Withdraw', component: Withdraw, seconds: WITHDRAW_SECONDS},
  {id: 'Interest', component: Interest, seconds: INTEREST_SECONDS},
  {id: 'TermDeposit', component: TermDeposit, seconds: TERM_DEPOSIT_SECONDS},
  {id: 'TermMaturity', component: TermMaturity, seconds: TERM_MATURITY_SECONDS},
  {id: 'CreditScore', component: CreditScore, seconds: CREDIT_SECONDS},
  {id: 'Loan', component: Loan, seconds: LOAN_SECONDS},
  {id: 'LoanRepay', component: LoanRepay, seconds: LOAN_REPAY_SECONDS},
  {id: 'RateSeesaw', component: RateSeesaw, seconds: RATE_SECONDS},
];

export const Root = () => (
  <>
    {SCENES.map(({id, component, seconds}) => [
      <Composition key={id} id={id} component={component} durationInFrames={Math.round(FPS * seconds)} fps={FPS} width={1920} height={1080} />,
      <Composition key={`${id}4K`} id={`${id}4K`} component={component} durationInFrames={Math.round(FPS * seconds)} fps={FPS} width={3840} height={2160} />,
    ])}
  </>
);
